#!/usr/bin/env python3
"""Measures which keyboard shortcuts a browser on Windows hands to a web page.

Real key events are sent by Windows itself (SendInput) to a plain browser tab. The page in the tab
calls preventDefault on every keydown, as the game does, and reports what it received to a small
server in this script. A shortcut counts as delivered only if the page got the keydown and still
had the keyboard afterwards. Standard library only.

    python tools/delivery/measure.py --browser chrome --list list.json --out result.json

--mode tab (the default) measures an ordinary tab. --mode fullscreen puts the page in fullscreen
first, as the game's Fullscreen button does; --mode fullscreen-lock also asks for Keyboard Lock,
which the game does where the browser has it. In those modes a shortcut that takes the page out of
fullscreen does not count as delivered.

The list comes from `node tools/delivery-list.ts win --out list.json`.
"""

import argparse
import ctypes
import datetime
import http.server
import json
import os
import platform
import shutil
import subprocess
import sys
import tempfile
import threading
import time

TITLE = 'Key delivery test'

PAGE = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>%s</title>
<style>html,body{height:100%%;margin:0;background:#10131a;color:#e8ecf4;font:20px sans-serif}
body{display:grid;place-items:center}</style></head>
<body><p id="last">waiting for keys</p>
<script>
const post = (path, body) => fetch(path, { method: 'POST', body: JSON.stringify(body) }).catch(() => {});
addEventListener('keydown', (e) => {
  e.preventDefault();
  if (e.repeat) return;
  document.getElementById('last').textContent = e.code;
  post('/key', { code: e.code, ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey });
}, true);
addEventListener('keyup', (e) => e.preventDefault(), true);
const mode = new URLSearchParams(location.search).get('mode') || 'tab';
let lock = 'off';
addEventListener('pointerdown', async () => {
  if (mode === 'tab' || document.fullscreenElement) return;
  try { await document.documentElement.requestFullscreen(); } catch { return; }
  if (mode !== 'fullscreen-lock') return;
  if (!navigator.keyboard || !navigator.keyboard.lock) { lock = 'missing'; return; }
  try { await navigator.keyboard.lock(); lock = 'on'; } catch { lock = 'refused'; }
});
setInterval(() => post('/beat', {
  focus: document.hasFocus(),
  visible: document.visibilityState === 'visible',
  fullscreen: !!document.fullscreenElement,
  lock,
  agent: navigator.userAgent,
}), 100);
</script></body></html>
""" % TITLE


class State:
    def __init__(self):
        self.mode = 'tab'
        self.lock = threading.Lock()
        self.keys = []
        self.beat_at = 0.0
        self.beat = {}

    def clear_keys(self):
        with self.lock:
            self.keys = []

    def add_key(self, key):
        with self.lock:
            self.keys.append(key)

    def set_beat(self, beat):
        with self.lock:
            self.beat = beat
            self.beat_at = time.monotonic()

    def saw(self, item):
        with self.lock:
            return any(
                key.get('code') == item['code']
                and all(bool(key.get(m)) == bool(item[m]) for m in ('ctrl', 'alt', 'shift', 'meta'))
                for key in self.keys
            )

    def seen(self):
        with self.lock:
            return list(self.keys)

    def problem(self):
        """None if the page is alive, holds the keyboard and is in the state the mode asks for."""
        with self.lock:
            if time.monotonic() - self.beat_at >= 0.6:
                return 'went away'
            if not (self.beat.get('focus') and self.beat.get('visible')):
                return 'lost the keyboard'
            if self.mode != 'tab' and not self.beat.get('fullscreen'):
                return 'left fullscreen'
            if self.mode == 'fullscreen-lock' and self.beat.get('lock') != 'on':
                return f"had no Keyboard Lock ({self.beat.get('lock')})"
            return None

    def ready(self):
        return self.problem() is None

    def agent(self):
        with self.lock:
            return self.beat.get('agent', '')


STATE = State()


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        body = PAGE.encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        length = int(self.headers.get('Content-Length') or 0)
        try:
            data = json.loads(self.rfile.read(length) or b'{}')
        except ValueError:
            data = {}
        if self.path == '/key':
            STATE.add_key(data)
        elif self.path == '/beat':
            STATE.set_beat(data)
        self.send_response(204)
        self.end_headers()


# --- Windows input -------------------------------------------------------------------------------

VK = {
    'Enter': 0x0D, 'Space': 0x20, 'Tab': 0x09, 'Escape': 0x1B, 'Backspace': 0x08,
    'Delete': 0x2E, 'Insert': 0x2D, 'Home': 0x24, 'End': 0x23, 'PageUp': 0x21, 'PageDown': 0x22,
    'ArrowLeft': 0x25, 'ArrowUp': 0x26, 'ArrowRight': 0x27, 'ArrowDown': 0x28,
    'Slash': 0xBF, 'Backslash': 0xDC, 'BracketLeft': 0xDB, 'BracketRight': 0xDD, 'Comma': 0xBC,
    'Period': 0xBE, 'Semicolon': 0xBA, 'Quote': 0xDE, 'Backquote': 0xC0, 'Minus': 0xBD, 'Equal': 0xBB,
    'NumpadAdd': 0x6B, 'NumpadSubtract': 0x6D, 'NumpadMultiply': 0x6A, 'NumpadDivide': 0x6F,
}
# Keys that carry the "extended" flag on a real keyboard; without it Windows reports a numpad key.
EXTENDED = {
    'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown',
    'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'NumpadDivide',
}
MODIFIER_VK = {'ctrl': 0x11, 'alt': 0x12, 'shift': 0x10, 'meta': 0x5B}

KEYEVENTF_EXTENDEDKEY = 0x0001
KEYEVENTF_KEYUP = 0x0002
MOUSEEVENTF_LEFTDOWN = 0x0002
MOUSEEVENTF_LEFTUP = 0x0004


def vk_for(code):
    if code.startswith('Key') and len(code) == 4:
        return ord(code[3])
    if code.startswith('Digit') and len(code) == 6:
        return ord(code[5])
    if code.startswith('F') and code[1:].isdigit():
        return 0x70 + int(code[1:]) - 1
    return VK[code]


class Windows:
    def __init__(self):
        from ctypes import wintypes

        self.wintypes = wintypes
        self.user32 = ctypes.WinDLL('user32', use_last_error=True)
        pointer_sized = ctypes.c_size_t

        class KEYBDINPUT(ctypes.Structure):
            _fields_ = [('wVk', wintypes.WORD), ('wScan', wintypes.WORD), ('dwFlags', wintypes.DWORD),
                        ('time', wintypes.DWORD), ('dwExtraInfo', pointer_sized)]

        class MOUSEINPUT(ctypes.Structure):
            _fields_ = [('dx', wintypes.LONG), ('dy', wintypes.LONG), ('mouseData', wintypes.DWORD),
                        ('dwFlags', wintypes.DWORD), ('time', wintypes.DWORD), ('dwExtraInfo', pointer_sized)]

        class INPUTUNION(ctypes.Union):
            _fields_ = [('ki', KEYBDINPUT), ('mi', MOUSEINPUT)]

        class INPUT(ctypes.Structure):
            _fields_ = [('type', wintypes.DWORD), ('u', INPUTUNION)]

        self.INPUT = INPUT
        u = self.user32
        u.SendInput.argtypes = [wintypes.UINT, ctypes.POINTER(INPUT), ctypes.c_int]
        u.SendInput.restype = wintypes.UINT
        u.MapVirtualKeyW.argtypes = [wintypes.UINT, wintypes.UINT]
        u.MapVirtualKeyW.restype = wintypes.UINT
        self.enum_proc = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
        u.EnumWindows.argtypes = [self.enum_proc, wintypes.LPARAM]
        u.IsWindowVisible.argtypes = [wintypes.HWND]
        u.GetWindowTextLengthW.argtypes = [wintypes.HWND]
        u.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
        u.GetWindowRect.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.RECT)]
        u.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
        u.SetForegroundWindow.argtypes = [wintypes.HWND]
        u.SetWindowPos.argtypes = [wintypes.HWND, wintypes.HWND, ctypes.c_int, ctypes.c_int,
                                   ctypes.c_int, ctypes.c_int, wintypes.UINT]
        u.SetCursorPos.argtypes = [ctypes.c_int, ctypes.c_int]

    def _send(self, record):
        sent = self.user32.SendInput(1, ctypes.byref(record), ctypes.sizeof(self.INPUT))
        if sent != 1:
            raise OSError(f'SendInput was refused (error {ctypes.get_last_error()})')

    def _key(self, vk, up, extended=False):
        record = self.INPUT()
        record.type = 1
        record.u.ki.wVk = vk
        record.u.ki.wScan = self.user32.MapVirtualKeyW(vk, 0)
        record.u.ki.dwFlags = (KEYEVENTF_KEYUP if up else 0) | (KEYEVENTF_EXTENDEDKEY if extended else 0)
        self._send(record)

    def chord(self, item):
        modifiers = [MODIFIER_VK[m] for m in ('ctrl', 'alt', 'shift', 'meta') if item[m]]
        key = vk_for(item['code'])
        extended = item['code'] in EXTENDED
        for vk in modifiers:
            self._key(vk, False, vk == 0x5B)
            time.sleep(0.03)
        self._key(key, False, extended)
        time.sleep(0.05)
        self._key(key, True, extended)
        for vk in reversed(modifiers):
            time.sleep(0.03)
            self._key(vk, True, vk == 0x5B)

    def release_modifiers(self):
        for vk in MODIFIER_VK.values():
            self._key(vk, True, vk == 0x5B)

    def find_window(self, part):
        found = []

        def visit(hwnd, _):
            if self.user32.IsWindowVisible(hwnd):
                length = self.user32.GetWindowTextLengthW(hwnd)
                text = ctypes.create_unicode_buffer(length + 1)
                self.user32.GetWindowTextW(hwnd, text, length + 1)
                if part in text.value:
                    found.append(hwnd)
            return True

        self.user32.EnumWindows(self.enum_proc(visit), 0)
        return found[0] if found else None

    def click_into(self, hwnd):
        """Brings the window to the front and clicks in the middle of the page."""
        u = self.user32
        u.ShowWindow(hwnd, 3)  # maximised
        u.SetWindowPos(hwnd, -1, 0, 0, 0, 0, 0x0001 | 0x0002)  # topmost; keep size and place
        u.SetForegroundWindow(hwnd)
        time.sleep(0.3)
        rect = self.wintypes.RECT()
        u.GetWindowRect(hwnd, ctypes.byref(rect))
        x = rect.left + int((rect.right - rect.left) * 0.4)
        y = rect.top + int((rect.bottom - rect.top) * 0.6)
        u.SetCursorPos(x, y)
        time.sleep(0.1)
        for flag in (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP):
            record = self.INPUT()
            record.type = 0
            record.u.mi.dwFlags = flag
            self._send(record)
            time.sleep(0.05)


# --- Browser -------------------------------------------------------------------------------------

BROWSERS = {
    'chrome': {
        'name': 'Google Chrome',
        'image': 'chrome.exe',
        'paths': [
            r'%ProgramFiles%\Google\Chrome\Application\chrome.exe',
            r'%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe',
        ],
    },
    'edge': {
        'name': 'Microsoft Edge',
        'image': 'msedge.exe',
        'paths': [
            r'%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe',
            r'%ProgramFiles%\Microsoft\Edge\Application\msedge.exe',
        ],
    },
}


class Rig:
    def __init__(self, browser, url):
        self.browser = BROWSERS[browser]
        self.url = url
        self.windows = Windows()
        self.profile = None
        self.launches = 0
        self.exe = next((p for p in map(os.path.expandvars, self.browser['paths']) if os.path.exists(p)), None)
        if not self.exe:
            raise SystemExit(f"{self.browser['name']} is not installed on this machine")

    def stop(self):
        subprocess.run(['taskkill', '/F', '/T', '/IM', self.browser['image']],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(0.8)
        if self.profile:
            shutil.rmtree(self.profile, ignore_errors=True)
            self.profile = None

    def start(self):
        """Opens the test page in a new, empty browser profile and gives it the keyboard."""
        for _ in range(3):
            self.stop()
            self.windows.release_modifiers()
            self.launches += 1
            # A new profile each time: no restore-pages bubble after the browser was stopped by force.
            self.profile = tempfile.mkdtemp(prefix='key-delivery-')
            subprocess.Popen([
                self.exe, f'--user-data-dir={self.profile}', '--no-first-run', '--no-default-browser-check',
                '--disable-search-engine-choice-screen', '--disable-features=PrivacySandboxSettings4',
                '--start-maximized', '--new-window', self.url,
            ])
            deadline = time.monotonic() + 30
            hwnd = None
            while time.monotonic() < deadline and not hwnd:
                time.sleep(0.25)
                hwnd = self.windows.find_window(TITLE)
            if not hwnd:
                continue
            time.sleep(1.0)
            self.windows.click_into(hwnd)
            deadline = time.monotonic() + 6
            while time.monotonic() < deadline and not STATE.ready():
                time.sleep(0.1)
            if STATE.mode != 'tab':
                time.sleep(1.0)  # the move into fullscreen has an animation
            if STATE.ready() and self.press(CONTROL_KEY) == (True, None):
                return
            print(f'start {self.launches}: page {STATE.problem() or "got no plain key press"}', flush=True)
        raise SystemExit('The test page never received a plain key press: the rig does not work here.')

    def press(self, item):
        """Sends one shortcut. Returns (page got the keydown, what is wrong with the page afterwards or None)."""
        STATE.clear_keys()
        self.windows.chord(item)
        time.sleep(0.6)
        return STATE.saw(item), STATE.problem()


CONTROL_KEY = {'keystroke': 'K', 'code': 'KeyK', 'ctrl': False, 'alt': False, 'shift': False, 'meta': False}
# Windows itself acts on this one whatever is sent by software, so pressing it would prove nothing.
NEVER_SENT = {'alt ctrl DELETE': 'Windows takes it before any program; software cannot send it'}

MODES = {
    'tab': 'plain tab, not fullscreen',
    'fullscreen': 'fullscreen from the page (requestFullscreen), no Keyboard Lock',
    'fullscreen-lock': 'fullscreen from the page (requestFullscreen) with Keyboard Lock',
}


def outcome(pressed):
    """None if the shortcut was delivered, else what was seen."""
    got, problem = pressed
    if got and not problem:
        return None
    if got:
        return f'the page got the keydown, then {problem}'
    return f"the page got nothing and {problem or 'kept the keyboard'}"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--browser', choices=sorted(BROWSERS), required=True)
    parser.add_argument('--list', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--mode', choices=sorted(MODES), default='tab')
    args = parser.parse_args()
    STATE.mode = args.mode
    if sys.platform != 'win32':
        raise SystemExit('This measurement sends keys through Windows; run it on Windows.')

    with open(args.list, encoding='utf-8') as handle:
        items = json.load(handle)['keystrokes']

    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    rig = Rig(args.browser, f'http://127.0.0.1:{server.server_address[1]}/?mode={args.mode}')

    results, notes, never_sent = {}, {}, {}
    rig.start()
    agent = STATE.agent()
    for item in items:
        name = item['keystroke']
        if name in NEVER_SENT:
            never_sent[name] = NEVER_SENT[name]
            continue
        if not STATE.ready():
            rig.start()
        problem = outcome(rig.press(item))
        if problem:
            # Once more in a newly opened browser, so one bad moment of the rig is not written down.
            rig.start()
            again = outcome(rig.press(item))
            if again is None:
                notes[name] = f'delivered on the second try; first try: {problem}'
            else:
                rig.start()
            problem = again
        results[name] = 'taken' if problem else 'delivered'
        if problem:
            notes[name] = problem
        print(f"{name:28} {results[name]:10} {notes.get(name, '')}", flush=True)
    rig.stop()

    table = {
        'platform': 'win',
        'os': platform.platform(),
        'machine': 'GitHub-hosted runner' if os.environ.get('GITHUB_ACTIONS') else platform.node(),
        'browser': f"{rig.browser['name']}, {MODES[args.mode]}",
        'mode': args.mode,
        'userAgent': agent,
        'date': datetime.date.today().isoformat(),
        'method': (
            'Real key events sent by Windows (SendInput) to a page that calls preventDefault on every '
            'keydown and reports what it receives. A shortcut that did not arrive was pressed once more '
            'in a newly opened browser. tools/delivery/measure.py'
        ),
        'legend': {
            'delivered': 'the page received the keydown and still had the keyboard afterwards',
            'taken': 'the browser or Windows acted on it: the page got nothing, lost the keyboard, or left the mode measured',
        },
        'neverSent': never_sent,
        'browserStarts': rig.launches,
        'results': results,
        'notes': notes,
    }
    with open(args.out, 'w', encoding='utf-8') as handle:
        json.dump(table, handle, indent=2)
        handle.write('\n')
    delivered = sum(1 for value in results.values() if value == 'delivered')
    print(f'{delivered} of {len(results)} delivered; table written to {args.out}')
    print('-----BEGIN DELIVERY TABLE-----')
    print(json.dumps(table))
    print('-----END DELIVERY TABLE-----')


if __name__ == '__main__':
    main()
