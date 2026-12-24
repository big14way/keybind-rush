// Records the footage for the Keybind Rush demo video from the real game (dev server on 5183).
//   PLAYWRIGHT_DIR=<a folder with playwright installed> VIDEO_WORK=<a folder outside the repo> \
//     node docs/video/record.mjs populate | main | board | staff | card
// Clips, stills and the saved browser state go to VIDEO_WORK. The cut is then built from demo.json.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(process.env.PLAYWRIGHT_DIR.replace(/\/?$/, '/'));
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:5183';
const HERE = process.env.VIDEO_WORK.replace(/\/?$/, '/');
const CLIPS = HERE + 'clips';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stage = process.argv[2];

const state = (page) => page.evaluate(() => ({ screen: window.keybindRush.screen(), cur: window.keybindRush.current() }));
async function answer(page, keys) {
  if (keys.kind === 'chord') {
    const mods = [keys.ctrl && 'Control', keys.alt && 'Alt', keys.shift && 'Shift', keys.meta && 'Meta'].filter(Boolean);
    await page.keyboard.press([...mods, keys.code].join('+'));
  } else if (keys.kind === 'double') {
    await page.keyboard.press(keys.key); await sleep(110); await page.keyboard.press(keys.key);
  } else {
    for (const code of keys.codes) { await page.keyboard.press(code); await sleep(170); }
  }
}
/** Plays whatever round is on screen until it leaves the play screen. plan(n) says how to answer prompt n. */
async function playRound(page, plan, { until = 'result', maxMs = 120000, mark = () => {} } = {}) {
  let n = 0, last = null; const t0 = Date.now();
  for (;;) {
    if (Date.now() - t0 > maxMs) return n;
    const s = await state(page);
    if (s.screen === until) return n;
    if (s.screen !== 'play' || !s.cur) { await sleep(70); continue; }
    if (s.cur.id === last) { await sleep(50); continue; }
    const step = plan(n);
    mark(`prompt${n}:${step.how}`);
    if (step.how === 'skip') { last = s.cur.id; n += 1; continue; }
    await sleep(step.wait);
    if (step.how === 'wrong') { await page.keyboard.press('KeyJ'); await sleep(1100); }
    const now = await state(page);
    if (now.screen === 'play' && now.cur && now.cur.id === s.cur.id) await answer(page, s.cur.keys);
    last = s.cur.id; n += 1;
    await sleep(260);
  }
}
const typeName = async (page, name) => { for (const ch of name) { await page.keyboard.press(/[0-9]/.test(ch) ? 'Digit' + ch : 'Key' + ch); await sleep(130); } };
const rnd = (a, b) => a + Math.random() * (b - a);
const film = (extra = {}) => ({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2, recordVideo: { dir: CLIPS + '/.raw', size: { width: 1920, height: 1080 } }, ...extra });
async function keep(page, ctx, name, marks) {
  const video = page.video();
  await ctx.close();
  fs.renameSync(await video.path(), `${CLIPS}/${name}.webm`);
  fs.writeFileSync(`${CLIPS}/${name}.marks.json`, JSON.stringify(marks, null, 1));
  fs.writeFileSync(`${CLIPS}/${name}.webm.clicks.json`, '[]');
  console.log(name, 'saved;', marks.map((m) => `${m.t.toFixed(1)} ${m.what}`).join(' | '));
}
const marker = () => { const t0 = Date.now(); const marks = []; return { marks, mark: (what) => marks.push({ t: (Date.now() - t0) / 1000, what }) }; };

const browser = await chromium.launch();

if (stage === 'populate') {
  // Five full rounds played by this script under the game's own random callsigns, so the board,
  // the day's counts and "today's best" hold real results of the real game.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/staff.html`);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('keybind-rush.settings.v1', JSON.stringify({ targetScore: 3000, targetName: '' })); });
  const styles = [ [1500, 2400, 0.25, 0.08], [1900, 2900, 0.35, 0.1], [1300, 2100, 0.18, 0.05], [2100, 3200, 0.4, 0.12], [1600, 2600, 0.3, 0.06] ];
  for (let i = 0; i < styles.length; i += 1) {
    const [a, b, hintRate, wrongRate] = styles[i];
    await page.goto(`${BASE}/?mute=1&seed=${101 + i * 7}`); await sleep(600);
    await page.keyboard.press('KeyK'); await sleep(400); await page.keyboard.press('Enter');
    const n = await playRound(page, (k) => { const r = Math.random(); return k === 0 ? { how: 'teach', wait: 1500 } : r < wrongRate ? { how: 'wrong', wait: 700 } : r < wrongRate + hintRate ? { how: 'hint', wait: 2700 } : { how: 'quick', wait: rnd(a, b) }; });
    await sleep(1500);
    const sum = await page.evaluate(() => window.keybindRush.summary());
    console.log('round', i + 1, 'prompts', n, 'score', sum?.score, 'reason', sum?.reason);
  }
  await ctx.storageState({ path: HERE + 'state.json' });
  await ctx.close();
}

if (stage === 'main') {
  const ctx = await browser.newContext(film({ storageState: HERE + 'state.json' }));
  const page = await ctx.newPage(); const { marks, mark } = marker();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?mute=1&seed=7`); mark('attract');
  await sleep(4200);
  await page.keyboard.press('KeyK'); mark('name'); await sleep(900);
  await typeName(page, 'BIG14WAY'); await sleep(800);
  await page.keyboard.press('Enter'); mark('countdown');
  const plan = (k) => k === 0 ? { how: 'teach', wait: 3200 }
    : k === 6 ? { how: 'hint', wait: 3000 }
    : k === 9 ? { how: 'wrong', wait: 900 }
    : k === 15 || k === 22 ? { how: 'hint', wait: 2700 }
    : { how: 'quick', wait: k < 6 ? rnd(1500, 1900) : rnd(1100, 1700) };
  await playRound(page, plan, { mark }); mark('result');
  await sleep(2500);
  await page.screenshot({ path: HERE + 'stills/result.png' });
  const codes = await page.$('.codes'); if (codes) await codes.screenshot({ path: HERE + 'stills/codes.png' });
  // The take-home card's address is only on screen as a QR code: read it the way a phone would.
  const pixels = await page.evaluate(async () => {
    const figure = [...document.querySelectorAll('figure.code')].find((f) => /three home/i.test(f.textContent ?? ''));
    const svg = figure?.querySelector('svg'); if (!svg) return null;
    const image = new Image();
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 640;
    const c = canvas.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, 640, 640); c.drawImage(image, 20, 20, 600, 600);
    return Array.from(c.getImageData(0, 0, 640, 640).data);
  });
  const jsQR = createRequire(new URL('../../', import.meta.url))('jsqr');
  const read = pixels ? jsQR(Uint8ClampedArray.from(pixels), 640, 640) : null;
  const card = read?.data ?? null;
  fs.writeFileSync(HERE + 'card-link.txt', card ?? '');
  await sleep(6500);
  await page.keyboard.press('Space'); mark('drill');
  await playRound(page, (k) => ({ how: 'quick', wait: k === 0 ? 1500 : 1250 }), { mark }); mark('drill-done');
  await sleep(5500); mark('end');
  await page.screenshot({ path: HERE + 'stills/drill-done.png' });
  await ctx.storageState({ path: HERE + 'state2.json' });
  console.log('card link saved:', card ? 'yes' : 'NO', '| errors:', errors.length, errors[0] ?? '');
  await keep(page, ctx, 'main', marks);
}

if (stage === 'board') {
  const ctx = await browser.newContext(film({ storageState: HERE + 'state2.json' }));
  const board = await ctx.newPage(); const { marks, mark } = marker();
  await board.goto(`${BASE}/board.html`); mark('board');
  const player = await ctx.newPage();
  await player.goto(`${BASE}/?mute=1&seed=23`);
  await board.bringToFront();
  await sleep(3500);
  await player.keyboard.press('KeyK'); await sleep(400); await player.keyboard.press('Enter'); mark('player-starts');
  await playRound(player, (k) => k === 0 ? { how: 'teach', wait: 1400 } : { how: 'quick', wait: rnd(1100, 1700) }, { mark, maxMs: 21000 });
  mark('end');
  await board.screenshot({ path: HERE + 'stills/board.png' });
  const v = player.video(); await player.close(); try { fs.unlinkSync(await v.path()); } catch {}
  await keep(board, ctx, 'board', marks);
}

if (stage === 'staff') {
  const ctx = await browser.newContext(film({ storageState: HERE + 'state2.json' }));
  const page = await ctx.newPage(); const { marks, mark } = marker();
  await page.goto(`${BASE}/staff.html`); mark('staff');
  // The staff page is a narrow column: enlarged so its words can be read in a video.
  await page.evaluate(() => { document.documentElement.style.zoom = '1.5'; });
  await sleep(2600);
  const glide = (to, ms) => page.evaluate(([y, d]) => new Promise((res) => { const from = scrollY, t0 = performance.now(); const step = (t) => { const p = Math.min((t - t0) / d, 1), e = 1 - Math.pow(1 - p, 3); scrollTo(0, from + (y - from) * e); p < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); }), [to, ms]);
  const height = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await glide(height * 0.3, 1800); await sleep(2600);
  await glide(height * 0.62, 1800); await sleep(2400);
  await glide(height * 0.88, 1800); await sleep(2200);
  mark('arena');
  await page.goto(`${BASE}/?deck=arena&mute=1&seed=3`); await sleep(3200);
  await page.keyboard.press('KeyK'); await sleep(400); await page.keyboard.press('Enter'); mark('arena-countdown');
  await playRound(page, (k) => ({ how: k === 0 ? 'teach' : 'quick', wait: k === 0 ? 2200 : rnd(1300, 1700) }), { mark, maxMs: 19000 });
  mark('end');
  await keep(page, ctx, 'staff', marks);
}

if (stage === 'card') {
  // Same card address as in the QR code, opened from the local copy of the game so the footage shows this build.
  const link = fs.readFileSync(HERE + 'card-link.txt', 'utf8').trim().replace('https://keybindrush.vercel.app', BASE);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, recordVideo: { dir: CLIPS + '/.raw', size: { width: 780, height: 1688 } } });
  const page = await ctx.newPage(); const { marks, mark } = marker();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(link); mark('card');
  await sleep(5200);
  await page.screenshot({ path: HERE + 'stills/card.png' });
  // What the card says each prompt's keys are, to find the matching tap option later.
  const onCard = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.c-list li')].map((li) => [li.querySelector('.c-name')?.textContent ?? '', [...li.querySelectorAll('kbd')].map((k) => k.title).join('+')])));
  const practise = page.getByText(/Practise th/).first();
  await practise.scrollIntoViewIfNeeded(); await sleep(900);
  await practise.tap(); mark('practise');
  await sleep(2600);
  console.log('screen after practise:', await page.evaluate(() => window.keybindRush?.screen?.()), '| touch:', await page.evaluate(() => window.keybindRush?.touch?.()));
  const start = page.locator('button.big-button').first();
  if (await start.count()) { await start.tap(); mark('practice-start'); }
  for (let i = 0, done = 0; i < 400 && done < 3; i += 1) {
    const s = await state(page);
    if (s.screen !== 'play') { if (done > 0) break; await sleep(100); continue; }
    // The first two are tapped from memory (the option whose keys match the card); the last one waits for the hint.
    const name = s.cur?.id ? await page.evaluate(() => document.querySelector('.prompt-name')?.textContent ?? '') : '';
    const options = await page.evaluate(() => [...document.querySelectorAll('.choice')].map((c) => [...c.querySelectorAll('kbd')].map((k) => k.title).join('+')));
    const want = onCard[name] ? options.indexOf(onCard[name]) : -1;
    if (done < 2 && want >= 0) { await sleep(1150); await page.locator('.choice').nth(want).dispatchEvent('pointerdown'); done += 1; mark('tap' + done + ':memory'); await sleep(350); continue; }
    const hinted = page.locator('.choice.is-hint').first();
    if (await hinted.count()) { await sleep(700); await hinted.dispatchEvent('pointerdown'); done += 1; mark('tap' + done + ':hint'); await sleep(900); } else await sleep(100);
  }
  await sleep(4200); mark('end');
  await page.screenshot({ path: HERE + 'stills/practice-done.png' });
  console.log('errors:', errors.length, errors[0] ?? '');
  await keep(page, ctx, 'card', marks);
}
await browser.close();
