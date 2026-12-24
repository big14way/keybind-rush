#!/usr/bin/env python3
"""Measures which keyboard shortcuts a browser hands to a web page, on Windows or Linux.

Real key events are sent by the operating system (SendInput on Windows, XTEST through xdotool on
Linux) to a browser window. The page in it reports what it received to a small server in this
script. A shortcut counts as delivered only if the page got the keydown and afterwards was still
alive, still had the keyboard and was still in the state the mode asks for. Standard library only.

    python tools/delivery/measure.py --browser chrome --list list.json --out result.json

The list comes from `node tools/delivery-list.ts win --out list.json`.

--mode tab (the default): a test page in an ordinary tab. The page calls preventDefault on every
  keydown, as the game does.
--mode fullscreen: the test page puts itself in fullscreen first (requestFullscreen from a click).
--mode fullscreen-lock: the same, and it asks for Keyboard Lock.
--mode app: the test page in an app window (the browser's --app switch), which is the kind of
  window an installed web app gets.
--mode game: the game itself, from --dist (the output of `pnpm build`), put in fullscreen with a
  real click on its own Fullscreen button. A small reporting script is added to the page it is
  served with; the game's files are not changed.

On Linux the script needs xdotool and openbox and an X display (xvfb-run is enough). Openbox is
started with no key bindings of its own, so what is measured is the browser, not a desktop.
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
GAME_TITLE = 'Keybind Rush'
FULLSCREEN_MODES = ('fullscreen', 'fullscreen-lock', 'game')

# Added to whatever page is measured: tells the server what the page received and how it is doing.
REPORTER = """
(() => {
  const post = (path, body) => fetch(path, { method: 'POST', body: JSON.stringify(body) }).catch(() => {});
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    post('/key', { code: e.code, ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey });
  }, true);
  let errors = 0;
  addEventListener('error', () => { errors += 1; });
  addEventListener('unhandledrejection', () => { errors += 1; });
  const stored = () => {
    try { return JSON.parse(localStorage.getItem('keybind-rush.scores.v1') || '[]').length; } catch { return -1; }
  };
  let rows = 0;
  let beats = 0;
  setInterval(() => {
    if (beats++ % 20 === 0 && window.keybindRush) rows = stored();
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Fullscreen');
    const box = button ? button.getBoundingClientRect() : null;
    const game = window.keybindRush || null;
    const screen = game && game.screen ? game.screen() : '';
    const current = game && game.current ? game.current() : null;
    const summary = game && game.summary && screen === 'result' ? game.summary() : null;
    post('/beat', {
      focus: document.hasFocus(),
      visible: document.visibilityState === 'visible',
      fullscreen: !!document.fullscreenElement,
      lock: window.__lock || 'off',
      screen,
      // For the endurance run (tools/delivery/endure.py): what the game asks, and how the page is doing.
      current: current ? { id: current.id, keys: current.keys } : null,
      summary: summary ? { score: summary.score, hits: summary.hits, hinted: summary.hinted, skipped: summary.skipped, wrong: summary.wrong, reason: summary.reason } : null,
      errors,
      nodes: document.getElementsByTagName('*').length,
      heap: performance.memory ? performance.memory.usedJSHeapSize : null,
      rows,
      button: box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null,
      view: { sx: screenX, sy: screenY, ow: outerWidth, oh: outerHeight, iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio },
      agent: navigator.userAgent,
    });
  }, 100);
})();
"""

PAGE = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>%s</title>
<style>html,body{height:100%%;margin:0;background:#10131a;color:#e8ecf4;font:20px sans-serif}
body{display:grid;place-items:center}</style></head>
<body><p id="last">waiting for keys</p>
<script>
addEventListener('keydown', (e) => {
  e.preventDefault();
  if (!e.repeat) document.getElementById('last').textContent = e.code;
}, true);
addEventListener('keyup', (e) => e.preventDefault(), true);
const mode = new URLSearchParams(location.search).get('mode') || 'tab';
addEventListener('pointerdown', async () => {
  if (!mode.startsWith('fullscreen') || document.fullscreenElement) return;
  try { await document.documentElement.requestFullscreen(); } catch { return; }
  if (mode !== 'fullscreen-lock') return;
  if (!navigator.keyboard || !navigator.keyboard.lock) { window.__lock = 'missing'; return; }
  try { await navigator.keyboard.lock(); window.__lock = 'on'; } catch { window.__lock = 'refused'; }
});
</script>
<script>%s</script></body></html>
""" % (TITLE, REPORTER)

CONTENT_TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
    '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
    '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
}


class State:
    def __init__(self):
        self.mode = 'tab'
        self.dist = None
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
        """What the page did receive, as text: for a shortcut that did not arrive as sent."""
        with self.lock:
            return ', '.join(
                ' '.join([m for m in ('ctrl', 'alt', 'shift', 'meta') if key.get(m)] + [str(key.get('code'))])
                for key in self.keys
            )

    def problem(self):
        """None if the page is alive, holds the keyboard and is in the state the mode asks for."""
        with self.lock:
            if time.monotonic() - self.beat_at >= 0.6:
                return 'went away'
            if not (self.beat.get('focus') and self.beat.get('visible')):
                return 'lost the keyboard'
            if self.mode in FULLSCREEN_MODES and not self.beat.get('fullscreen'):
                return 'left fullscreen'
            if self.mode == 'fullscreen-lock' and self.beat.get('lock') != 'on':
                return f"had no Keyboard Lock ({self.beat.get('lock')})"
            return None

    def ready(self):
        return self.problem() is None

    def get(self, name, default=None):
        """A value from the page's latest report, or the default if the page has stopped reporting."""
        with self.lock:
            if time.monotonic() - self.beat_at >= 0.6:
                return default
            return self.beat.get(name, default)

    def agent(self):
        with self.lock:
            return self.beat.get('agent', '')


STATE = State()


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        kind, body = 'text/html; charset=utf-8', PAGE.encode('utf-8')
        if STATE.dist:
            # The built game, as it is, with the reporting script added to its start page.
            name = self.path.split('?')[0].lstrip('/') or 'index.html'
            path = os.path.normpath(os.path.join(STATE.dist, name))
            if not path.startswith(STATE.dist) or not os.path.isfile(path):
                self.send_response(404)
                self.end_headers()
                return
            with open(path, 'rb') as handle:
                body = handle.read()
            kind = CONTENT_TYPES.get(os.path.splitext(path)[1], 'application/octet-stream')
            if name == 'index.html':
                body = body.replace(b'</body>', b'<script>' + REPORTER.encode('utf-8') + b'</script></body>')
        self.send_response(200)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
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

    def double(self, key):
        """A modifier tapped twice, such as Shift Shift."""
        vk = MODIFIER_VK['shift' if key == 'Shift' else 'ctrl']
        for _ in range(2):
            self._key(vk, False)
            time.sleep(0.04)
            self._key(vk, True)
            time.sleep(0.09)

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

    def front(self, hwnd):
        """Brings the window to the front, maximised."""
        u = self.user32
        u.ShowWindow(hwnd, 3)  # maximised
        u.SetWindowPos(hwnd, -1, 0, 0, 0, 0, 0x0001 | 0x0002)  # topmost; keep size and place
        u.SetForegroundWindow(hwnd)
        time.sleep(0.3)

    def box(self, hwnd):
        rect = self.wintypes.RECT()
        self.user32.GetWindowRect(hwnd, ctypes.byref(rect))
        return rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top

    def click_at(self, x, y):
        self.user32.SetCursorPos(int(x), int(y))
        time.sleep(0.1)
        for flag in (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP):
            record = self.INPUT()
            record.type = 0
            record.u.mi.dwFlags = flag
            self._send(record)
            time.sleep(0.05)

    def stop_browser(self, browser, process):
        subprocess.run(['taskkill', '/F', '/T', '/IM', browser['image']],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


# --- Linux input ---------------------------------------------------------------------------------

KEYSYM = {
    'Enter': 'Return', 'Space': 'space', 'Tab': 'Tab', 'Escape': 'Escape', 'Backspace': 'BackSpace',
    'Delete': 'Delete', 'Insert': 'Insert', 'Home': 'Home', 'End': 'End', 'PageUp': 'Prior',
    'PageDown': 'Next', 'ArrowLeft': 'Left', 'ArrowUp': 'Up', 'ArrowRight': 'Right', 'ArrowDown': 'Down',
    'Slash': 'slash', 'Backslash': 'backslash', 'BracketLeft': 'bracketleft',
    'BracketRight': 'bracketright', 'Comma': 'comma', 'Period': 'period', 'Semicolon': 'semicolon',
    'Quote': 'apostrophe', 'Backquote': 'grave', 'Minus': 'minus', 'Equal': 'equal',
    'NumpadAdd': 'KP_Add', 'NumpadSubtract': 'KP_Subtract', 'NumpadMultiply': 'KP_Multiply',
    'NumpadDivide': 'KP_Divide',
}
MODIFIER_KEYSYM = {'ctrl': 'ctrl', 'alt': 'alt', 'shift': 'shift', 'meta': 'super'}


# Function keys and numpad keys are sent by X keycode (evdev numbering). Sent by name, xdotool
# adds modifiers of its own for these keys, and the page then sees a different shortcut.
KEYCODE = {
    **{f'F{n}': 66 + n for n in range(1, 11)}, 'F11': 95, 'F12': 96,
    'NumpadDivide': 106, 'NumpadMultiply': 63, 'NumpadSubtract': 82, 'NumpadAdd': 86,
}


def keysym_for(code):
    if code in KEYCODE:
        return str(KEYCODE[code])
    if code.startswith('Key') and len(code) == 4:
        return code[3].lower()
    if code.startswith('Digit') and len(code) == 6:
        return code[5]
    return KEYSYM[code]


class Linux:
    def __init__(self):
        for tool in ('xdotool', 'openbox'):
            if not shutil.which(tool):
                raise SystemExit(f'{tool} is not installed')
        # A window manager is needed for focus and fullscreen; this one is told to take no keys.
        folder = tempfile.mkdtemp(prefix='key-delivery-wm-')
        config = os.path.join(folder, 'rc.xml')
        with open(config, 'w', encoding='utf-8') as handle:
            handle.write('<?xml version="1.0"?>\n<openbox_config xmlns="http://openbox.org/3.4/rc">'
                         '<keyboard></keyboard></openbox_config>\n')
        self.manager = subprocess.Popen(['openbox', '--config-file', config],
                                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1.5)

    def _run(self, *args):
        return subprocess.run(['xdotool', *args], capture_output=True, text=True).stdout

    def chord(self, item):
        names = [MODIFIER_KEYSYM[m] for m in ('ctrl', 'alt', 'shift', 'meta') if item[m]]
        self._run('key', '--delay', '40', '+'.join([*names, keysym_for(item['code'])]))

    def release_modifiers(self):
        self._run('keyup', 'ctrl', 'alt', 'shift', 'super')

    def double(self, key):
        """A modifier tapped twice, such as Shift Shift."""
        name = 'Shift_L' if key == 'Shift' else 'Control_L'
        for _ in range(2):
            self._run('key', name)
            time.sleep(0.09)

    def find_window(self, part):
        # A browser has several X windows with the page's name; the one to use is the largest.
        found = self._run('search', '--onlyvisible', '--name', part).split()
        if not found:
            return None
        return max(found, key=lambda window: self.box(window)[2] * self.box(window)[3])

    def front(self, window):
        self._run('windowactivate', '--sync', window)
        time.sleep(0.3)

    def box(self, window):
        values = dict(line.split('=') for line in self._run('getwindowgeometry', '--shell', window).split() if '=' in line)
        return tuple(int(values.get(name, 0)) for name in ('X', 'Y', 'WIDTH', 'HEIGHT'))

    def click_at(self, x, y):
        self._run('mousemove', str(int(x)), str(int(y)))
        time.sleep(0.1)
        self._run('click', '1')

    def stop_browser(self, browser, process):
        if process:
            try:
                os.killpg(process.pid, 9)
            except OSError:
                pass
        subprocess.run(['pkill', '-9', '-f', f'user-data-dir={tempfile.gettempdir()}/key-delivery-'],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


# --- Browser -------------------------------------------------------------------------------------

BROWSERS = {
    'chrome': {
        'name': 'Google Chrome',
        'image': 'chrome.exe',
        'commands': ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'],
        'paths': [
            r'%ProgramFiles%\Google\Chrome\Application\chrome.exe',
            r'%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe',
        ],
    },
    'edge': {
        'name': 'Microsoft Edge',
        'image': 'msedge.exe',
        'commands': ['microsoft-edge', 'microsoft-edge-stable'],
        'paths': [
            r'%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe',
            r'%ProgramFiles%\Microsoft\Edge\Application\msedge.exe',
        ],
    },
}


class Rig:
    def __init__(self, browser, url, mode):
        self.browser = BROWSERS[browser]
        self.url = url
        self.mode = mode
        self.profile = None
        self.process = None
        self.launches = 0
        if sys.platform == 'win32':
            self.system = Windows()
            self.exe = next((p for p in map(os.path.expandvars, self.browser['paths']) if os.path.exists(p)), None)
        else:
            self.system = Linux()
            self.exe = next((shutil.which(c) for c in self.browser['commands'] if shutil.which(c)), None)
        if not self.exe:
            raise SystemExit(f"{self.browser['name']} is not installed on this machine")

    def stop(self):
        self.system.stop_browser(self.browser, self.process)
        self.process = None
        time.sleep(0.8)
        if self.profile:
            shutil.rmtree(self.profile, ignore_errors=True)
            self.profile = None

    def _give_keyboard(self, window):
        """A real click: in the middle of the test page, or on the game's own Fullscreen button."""
        self.system.front(window)
        if self.mode != 'game':
            left, top, width, height = self.system.box(window)
            self.system.click_at(left + width * 0.4, top + height * 0.6)
            return True
        deadline = time.monotonic() + 15
        while time.monotonic() < deadline and not STATE.get('button'):
            time.sleep(0.2)
        button, view = STATE.get('button'), STATE.get('view')
        if not button or not view:
            return False
        # Where the page starts on the screen: the window's place plus its frame and toolbars.
        side = (view['ow'] - view['iw']) / 2
        x = view['sx'] + side + button['x']
        y = view['sy'] + (view['oh'] - view['ih']) - side + button['y']
        self.system.click_at(x * view['dpr'], y * view['dpr'])
        return True

    def start(self):
        """Opens the page in a new, empty browser profile and gives it the keyboard."""
        for _ in range(3):
            self.stop()
            self.system.release_modifiers()
            self.launches += 1
            # A new profile each time: no restore-pages bubble after the browser was stopped by force.
            self.profile = tempfile.mkdtemp(prefix='key-delivery-')
            target = [f'--app={self.url}'] if self.mode == 'app' else ['--new-window', self.url]
            self.process = subprocess.Popen([
                self.exe, f'--user-data-dir={self.profile}', '--no-first-run', '--no-default-browser-check',
                '--disable-search-engine-choice-screen', '--disable-features=PrivacySandboxSettings4',
                '--enable-precise-memory-info', '--start-maximized', *target,
            ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=sys.platform != 'win32')
            title = GAME_TITLE if self.mode == 'game' else TITLE
            deadline = time.monotonic() + 30
            window = None
            while time.monotonic() < deadline and not window:
                time.sleep(0.25)
                window = self.system.find_window(title)
            if not window:
                print(f'start {self.launches}: no browser window appeared', flush=True)
                continue
            time.sleep(1.0)
            if not self._give_keyboard(window):
                print(f'start {self.launches}: the page showed no Fullscreen button', flush=True)
                continue
            deadline = time.monotonic() + 6
            while time.monotonic() < deadline and not STATE.ready():
                time.sleep(0.1)
            if self.mode in FULLSCREEN_MODES:
                time.sleep(1.0)  # the move into fullscreen has an animation
            if STATE.ready() and self.press(CONTROL_KEY) == (True, None):
                return
            print(f'start {self.launches}: page {STATE.problem() or "got no plain key press"}', flush=True)
        raise SystemExit('The page never received a plain key press: the rig does not work here.')

    def press(self, item):
        """Sends one shortcut. Returns (page got the keydown, what is wrong with the page afterwards or None)."""
        STATE.clear_keys()
        self.system.chord(item)
        time.sleep(0.6)
        return STATE.saw(item), STATE.problem()


CONTROL_KEY = {'keystroke': 'K', 'code': 'KeyK', 'ctrl': False, 'alt': False, 'shift': False, 'meta': False}
# Windows itself acts on this one whatever is sent by software, so pressing it would prove nothing.
NEVER_SENT = {'alt ctrl DELETE': 'Windows takes it before any program; software cannot send it'}

MODES = {
    'tab': 'plain tab, not fullscreen',
    'fullscreen': 'fullscreen from the page (requestFullscreen), no Keyboard Lock',
    'fullscreen-lock': 'fullscreen from the page (requestFullscreen) with Keyboard Lock',
    'app': 'app window (--app), not fullscreen',
    'game': "the game itself (production build), in fullscreen from its own Fullscreen button",
}


def outcome(pressed):
    """None if the shortcut was delivered, else what was seen."""
    got, problem = pressed
    if got and not problem:
        return None
    if got:
        return f'the page got the keydown, then {problem}'
    seen = STATE.seen()
    got_text = f'the page got other keys ({seen})' if seen else 'the page got nothing'
    return f"{got_text} and {problem or 'kept the keyboard'}"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--browser', choices=sorted(BROWSERS), required=True)
    parser.add_argument('--list', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--mode', choices=sorted(MODES), default='tab')
    parser.add_argument('--dist', help='the built game (for --mode game)')
    args = parser.parse_args()
    STATE.mode = args.mode
    if sys.platform not in ('win32', 'linux'):
        raise SystemExit('This measurement sends keys through Windows or X11; run it on Windows or Linux.')
    if args.mode == 'game':
        if not args.dist or not os.path.isfile(os.path.join(args.dist, 'index.html')):
            raise SystemExit('--mode game needs --dist with the built game (run `pnpm build`)')
        STATE.dist = os.path.realpath(args.dist)

    with open(args.list, encoding='utf-8') as handle:
        items = json.load(handle)['keystrokes']

    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    query = 'mute=1' if args.mode == 'game' else f'mode={args.mode}'
    rig = Rig(args.browser, f'http://127.0.0.1:{server.server_address[1]}/?{query}', args.mode)

    results, notes, never_sent = {}, {}, {}
    rig.start()
    agent = STATE.agent()
    for item in items:
        name = item['keystroke']
        if sys.platform == 'win32' and name in NEVER_SENT:
            never_sent[name] = NEVER_SENT[name]
            continue
        if not STATE.ready():
            rig.start()
        on_screen = STATE.get('screen', '')
        problem = outcome(rig.press(item))
        if problem and on_screen:
            problem += f' (the game was on its {on_screen} screen)'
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
        'system': 'windows' if sys.platform == 'win32' else 'linux',
        'method': (
            ('Real key events sent by Windows (SendInput)' if sys.platform == 'win32' else
             'Real key events sent through X11 (xdotool, XTEST) on a virtual display (Xvfb) with the '
             'Openbox window manager set to take no shortcuts')
            + (' to the built game, served with a small script added that reports each keydown.'
               if args.mode == 'game' else
               ' to a page that calls preventDefault on every keydown and reports what it receives.')
            + ' A shortcut that did not arrive was pressed once more in a newly opened browser.'
            ' tools/delivery/measure.py'
        ),
        'legend': {
            'delivered': 'the page received the keydown and still had the keyboard afterwards',
            'taken': 'the browser or the system acted on it: the page got nothing, lost the keyboard, or left the mode measured',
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
