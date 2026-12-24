#!/usr/bin/env python3
"""Plays the built game at real speed for a set time, with real key events, and watches the page.

It uses the rig of measure.py: the game is served as built (with the small reporting script added),
opened in a browser, put in fullscreen by a click on its own Fullscreen button, and then played by
this script the way a line of visitors would: a callsign, a full round, sometimes the drill,
sometimes walking away so the result times out and the demo starts. Answers are a mix of quick
ones, ones given after the hint, wrong keys and prompts left to time out. Once a minute it writes
down the page's memory use, its number of elements, its error count and the scores it has stored.

    python tools/delivery/endure.py --browser chrome --dist dist --minutes 120 --out endurance.json

The run stops early, and fails, if the page goes away, loses the keyboard or leaves fullscreen.
"""

import argparse
import datetime
import http.server
import json
import os
import platform
import random
import sys
import threading
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import measure  # noqa: E402

STATE = measure.STATE


def plain(code):
    return {'keystroke': code, 'code': code, 'ctrl': False, 'alt': False, 'shift': False, 'meta': False}


def send_answer(system, keys):
    """Presses what the game asks for: a chord, a double tap, or keys one after another."""
    if keys['kind'] == 'chord':
        system.chord({**plain(keys['code']), **{m: bool(keys[m]) for m in ('ctrl', 'alt', 'shift', 'meta')}})
    elif keys['kind'] == 'double':
        system.double(keys['key'])
    else:
        for code in keys['codes']:
            system.chord(plain(code))
            time.sleep(0.12)


def page_problem():
    """A problem that is still there after three seconds; one missed report is not a problem."""
    deadline = time.monotonic() + 3
    problem = STATE.problem()
    while problem and time.monotonic() < deadline:
        time.sleep(0.2)
        problem = STATE.problem()
    return problem


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--browser', choices=sorted(measure.BROWSERS), required=True)
    parser.add_argument('--dist', required=True)
    parser.add_argument('--minutes', type=float, default=120)
    parser.add_argument('--out', required=True)
    parser.add_argument('--seed', type=int, default=1)
    args = parser.parse_args()
    if sys.platform not in ('win32', 'linux'):
        raise SystemExit('This run sends keys through Windows or X11; run it on Windows or Linux.')
    if not os.path.isfile(os.path.join(args.dist, 'index.html')):
        raise SystemExit('--dist must hold the built game (run `pnpm build`)')
    random.seed(args.seed)
    STATE.mode = 'game'
    STATE.dist = os.path.realpath(args.dist)

    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), measure.Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    rig = measure.Rig(args.browser, f'http://127.0.0.1:{server.server_address[1]}/?mute=1', 'game')
    rig.start()  # opens the browser, clicks the game's Fullscreen button, presses one plain key
    system = rig.system
    agent = STATE.agent()

    started = time.monotonic()
    end = started + args.minutes * 60
    counts = {
        'rounds': 0, 'drills': 0, 'walkedAway': 0, 'demosSeen': 0,
        'answers': 0, 'quick': 0, 'afterHint': 0, 'wrongKeys': 0, 'leftToTimeOut': 0, 'namesEntered': 0,
    }
    reasons = {}
    totals = {'score': 0, 'hits': 0, 'hinted': 0, 'skipped': 0, 'wrong': 0}
    not_accepted = {}
    samples = []
    incident = None

    last_screen = ''
    in_drill = False
    result_plan = None
    result_since = 0.0
    gone_since = 0.0
    prompt = {'id': None, 'plan': '', 'due': 0.0, 'tries': 0}
    next_sample = started

    while time.monotonic() < end:
        now = time.monotonic()
        if now >= next_sample:
            samples.append({
                'minute': round((now - started) / 60),
                'rounds': counts['rounds'],
                'heapMb': round((STATE.get('heap') or 0) / 1048576, 1),
                'nodes': STATE.get('nodes'),
                'errors': STATE.get('errors'),
                'storedScores': STATE.get('rows'),
            })
            print(json.dumps(samples[-1]), flush=True)
            next_sample += 60

        problem = page_problem()
        if problem:
            incident = f'after {round((now - started) / 60, 1)} minutes the page {problem}'
            break

        screen = STATE.get('screen', '')
        if screen != last_screen:
            if screen == 'result':
                result_since = now
                if in_drill:
                    counts['drills'] += 1
                    result_plan = 'again'
                else:
                    counts['rounds'] += 1
                    result_plan = random.choices(['drill', 'walk away', 'again'], [0.25, 0.1, 0.65])[0]
                    time.sleep(0.4)  # let the page report the round that just ended
                    summary = STATE.get('summary')
                    if summary:
                        reasons[summary['reason']] = reasons.get(summary['reason'], 0) + 1
                        for name in totals:
                            totals[name] += summary[name]
                in_drill = False
            elif screen == 'demo':
                counts['demosSeen'] += 1
            last_screen = screen

        if screen == 'play':
            current = STATE.get('current')
            if not current:
                time.sleep(0.1)
                continue
            if current['id'] != prompt['id']:
                # Mostly right answers, so most rounds run their full minute and some end on lives.
                plan = random.choices(['quick', 'hint', 'wrong', 'skip'], [0.55, 0.38, 0.04, 0.03])[0]
                delay = {'quick': random.uniform(0.3, 0.9), 'hint': random.uniform(2.3, 3.2), 'wrong': 0.5, 'skip': 0}[plan]
                prompt = {'id': current['id'], 'plan': plan, 'due': now + delay, 'tries': 0}
                if plan == 'skip':
                    counts['leftToTimeOut'] += 1
            if prompt['plan'] == 'skip' or now < prompt['due']:
                time.sleep(0.05)
                continue
            if prompt['plan'] == 'wrong':
                system.chord(plain('KeyJ'))  # no prompt in either deck is answered with a plain J
                counts['wrongKeys'] += 1
                prompt['plan'], prompt['due'] = 'hint', now + 1.0
                continue
            if prompt['tries'] >= 4:
                # The game did not take the answer four times: write it down and let the prompt time out.
                not_accepted[prompt['id']] = not_accepted.get(prompt['id'], 0) + 1
                prompt['plan'] = 'skip'
                continue
            send_answer(system, current['keys'])
            if prompt['tries'] == 0:
                counts['answers'] += 1
                counts['afterHint' if prompt['plan'] == 'hint' else 'quick'] += 1
            prompt['tries'] += 1
            prompt['due'] = time.monotonic() + 0.7
        elif screen == 'result':
            if now - result_since < 2.0:
                time.sleep(0.1)
            elif result_plan == 'drill':
                system.chord(plain('Space'))  # starts the drill if one is offered, else a new player
                in_drill = True
                result_plan = 'again'
                time.sleep(0.6)
                if STATE.get('screen', '') != 'play':
                    in_drill = False
            elif result_plan == 'walk away':
                counts['walkedAway'] += 1
                result_plan = 'gone'
                gone_since = now
            elif result_plan == 'again':
                system.chord(plain('Enter'))
                time.sleep(0.6)
            else:
                time.sleep(0.5)  # gone: the result times out by itself and the start screen comes back
        elif screen == 'attract':
            if result_plan == 'gone' and now - gone_since > 90:
                result_plan = None  # the demo did not start; do not wait for ever
            elif result_plan == 'gone':
                time.sleep(0.5)  # stay away until the demo has started
            else:
                system.chord(plain('KeyK'))
                time.sleep(0.6)
        elif screen == 'demo':
            if result_plan == 'gone':
                time.sleep(6)  # watch a little of the demo, then step up
                result_plan = None
            system.chord(plain('KeyK'))
            time.sleep(0.6)
        elif screen == 'name':
            for code in random.choice(['KeyB', 'KeyO', 'KeyT']), 'KeyX':
                system.chord(plain(code))
                time.sleep(0.08)
            system.chord(plain('Enter'))
            counts['namesEntered'] += 1
            time.sleep(0.8)
        else:
            time.sleep(0.2)  # countdown

    final = {
        'heapMb': round((STATE.get('heap') or 0) / 1048576, 1),
        'nodes': STATE.get('nodes'),
        'errors': STATE.get('errors'),
        'storedScores': STATE.get('rows'),
    }
    minutes = round((time.monotonic() - started) / 60, 1)
    rig.stop()

    heaps = [s['heapMb'] for s in samples if s['heapMb']]
    tenth = max(1, len(heaps) // 10)
    report = {
        'what': 'The built game played at real speed with real key events, in fullscreen from its own Fullscreen button',
        'system': 'windows' if sys.platform == 'win32' else 'linux',
        'os': platform.platform(),
        'machine': 'GitHub-hosted runner' if os.environ.get('GITHUB_ACTIONS') else platform.node(),
        'browser': rig.browser['name'],
        'userAgent': agent,
        'date': datetime.date.today().isoformat(),
        'minutesAskedFor': args.minutes,
        'minutesRun': minutes,
        'incident': incident,
        'counts': counts,
        'roundsEndedBy': reasons,
        'totalsFromTheGame': totals,
        'answersTheGameDidNotTake': not_accepted,
        'heapMbFirstTenth': round(sum(heaps[:tenth]) / tenth, 1) if heaps else None,
        'heapMbLastTenth': round(sum(heaps[-tenth:]) / tenth, 1) if heaps else None,
        'heapMbMax': max(heaps) if heaps else None,
        'nodesMax': max((s['nodes'] or 0) for s in samples) if samples else None,
        'final': final,
        'samples': samples,
        'method': 'tools/delivery/endure.py; keys sent by ' + ('Windows (SendInput)' if sys.platform == 'win32' else 'X11 (xdotool) on a virtual display'),
    }
    with open(args.out, 'w', encoding='utf-8') as handle:
        json.dump(report, handle, indent=2)
        handle.write('\n')
    print(f"{minutes} minutes, {counts['rounds']} rounds, {counts['drills']} drills, errors {final['errors']}, incident: {incident}")
    print('-----BEGIN ENDURANCE REPORT-----')
    print(json.dumps(report))
    print('-----END ENDURANCE REPORT-----')
    if incident or final['errors']:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
