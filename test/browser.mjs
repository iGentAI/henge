// The finished file in real browsers, opened from disk with the network off.
//
//   PLAYWRIGHT=/path/to/node_modules/playwright node test/browser.mjs [chromium] [firefox]
//
// Playwright is only needed for this test; Henge itself needs nothing.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const where = [process.env.PLAYWRIGHT, 'playwright'].filter(Boolean);
let pw = null; for (const w of where) { try { pw = require(w); break; } catch { /* try the next */ } }
if (!pw) { console.log('browser: skipped, because Playwright was not found'); process.exit(process.env.CI ? 1 : 0); }

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../dist/henge.html');
const names = process.argv.slice(2).length ? process.argv.slice(2) : ['chromium', 'firefox'];

const open = async (browser, file, size = { width: 1280, height: 800 }, more = {}) => {
  const context = await browser.newContext({ viewport: size, offline: true, acceptDownloads: true, ...more }), page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', (r) => { if (!/^(file|blob|data):/.test(r.url())) errors.push('asked the network for ' + r.url()); });
  const t = Date.now();
  await page.goto(pathToFileURL(file).href);
  await page.waitForFunction(() => window.henge && henge.door.waiting !== null && henge.past.count > 2, null, { timeout: 60000 });
  const say = (text) => page.evaluate((x) => henge.door.say(x), text);
  // frames of the world, not of the browser: how many a second, and the longest wait for one
  const frames = (ms) => page.evaluate((ms) => new Promise((done) => { const t0 = performance.now(), n0 = henge.past.count; let n = n0, last = t0, longest = 0; const f = (t) => { if (henge.past.count > n) { longest = Math.max(longest, t - last); n = henge.past.count; last = t; } if (t - t0 < ms) requestAnimationFrame(f); else done({ fps: (n - n0) * 1000 / (t - t0), longest }); }; requestAnimationFrame(f); }), ms);
  return { page, errors, say, frames, ready: Date.now() - t };
};

for (const name of names) {
  const browser = await pw[name].launch(), said = [];
  const { page, errors, say, frames, ready } = await open(browser, FILE);
  said.push(`ready in ${ready} ms`);

  // the walk: every stop is reached without trouble
  const stops = +(await say('length !the_walk')).split(' ')[0], rates = []; let longest = 0;
  for (let i = 1; i < stops; i++) { if (i === 1) await page.mouse.click(55, 24); else await page.keyboard.press('Space'); const r = await frames(900); rates.push(r.fps); longest = Math.max(longest, r.longest); assert.equal(await say('!walk_at'), `${i} : Int`); }
  assert.equal(await say('!trouble'), '"" : String'); rates.sort((a, b) => a - b); said.push(`walked to ${stops - 1} stops at ${rates[rates.length >> 1].toFixed(0)} frames a second (${rates[0].toFixed(0)} at the worst), the longest wait for one ${longest.toFixed(0)} ms`);

  // a page is made with the mouse and the keyboard
  await page.mouse.click(1110, 24); await frames(900);
  await page.keyboard.press('Control+a'); await page.keyboard.type('# Mine\n> 6 * 7'); await page.keyboard.press('Control+Enter'); await frames(300);
  assert.equal(await say('match find_thing "page 1" with | Some t -> True | None -> False'), 'True : Bool');
  assert.equal(await say('add_definition "mine = 41 + 1"'), '"mine" : String');

  // why, by the right mouse button
  await say('go_to_thing \"Ask why\"'); await frames(1200);
  await page.mouse.click(200, 135, { button: 'right' });
  await page.waitForFunction(() => henge.past.n > 1e6, null, { timeout: 20000 }); await frames(500);
  const told = await say('match inquiry.scenes with | (s : Scene) :: _ -> join " " (map fst s.story) | [] -> ""');
  assert.match(told, /This point became red/); await page.keyboard.press('Escape'); await frames(200);
  said.push(`asked why among ${((await page.evaluate(() => henge.past.n)) / 1e6).toFixed(0)} million instructions`);

  // something endless is undone, and nothing else is lost
  await say('add_definition "ever x = ever (x + 1)"');
  const lost = page.evaluate(() => henge.door.say('ever 1')).catch(() => null);
  await page.waitForFunction(() => henge.door.busy() > 4500, null, { timeout: 20000 });
  assert.match(await page.evaluate(() => { const b = document.getElementById('busy'); return getComputedStyle(b).display === 'block' ? b.textContent : ''; }), /may never end\. Press Escape/);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => henge.door.waiting !== null, null, { timeout: 20000 });
  assert.match(await say('!trouble'), /would not have come to an end/); assert.equal(await say('mine'), '42 : Int');
  assert.match(await say('add_definition "deeper x = 1 + deeper x"'), /deeper/); assert.match(await say('deeper 1'), /^! this goes too deep/);
  said.push('came back from something endless');

  // something is spoilt that every picture needs: the page says so and stands still, and Escape leads back to before that
  const note = () => page.evaluate(() => { const b = document.getElementById('busy'); return getComputedStyle(b).display === 'block' ? b.textContent : ''; }), spoil = (name, text) => say(`redefine (match get_global "${name}" with | Some g -> g | None -> fail "none") "${text}"`);
  for (const [name, text, why, after] of [['ease', 'ease t = t / 0', 'division by zero', 'ease 32768'], ['navigate', 'navigate () = fail \\"nowhere\\"', 'nowhere', '1']]) {
    const was = await say(after); await frames(200); assert.match(await spoil(name, text), /^\d+ : Int$/); page.evaluate(() => henge.door.say('go_to_stop 2')).catch(() => null);
    await page.waitForFunction(() => henge.door.waiting === 5, null, { timeout: 20000 }); assert.match(await note(), new RegExp(`No picture can be made any more: ${why}\\. Press Escape`));
    const still = () => page.evaluate(() => [henge.m.icount, henge.past.count]), at = await still(); await page.waitForTimeout(400); assert.deepEqual(await still(), at, 'it stands still');
    await page.keyboard.press('Escape'); await page.waitForFunction(() => henge.door.waiting !== 5, null, { timeout: 20000 }); await frames(300); assert.equal(await note(), ''); assert.match(await say('!trouble'), /no picture could be made any more/); assert.equal(await say(after), was, `${name} is what it was`); assert.equal(await say('mine'), '42 : Int', 'and nothing else is lost');
  }
  // (what fails in one thing does not stop the others)
  await say('add_definition "kept_text = match get_global \\"paint_walk\\" with | Some (g : Global) -> g.source | None -> fail \\"none\\""'); assert.match(await spoil('paint_walk', 'paint_walk () = fail \\"no walk\\"'), /^\d+ : Int$/); await frames(300); assert.equal(await note(), ''); assert.match(await say('!trouble'), /walk: no walk/);
  assert.match(await say('redefine (match get_global "paint_walk" with | Some g -> g | None -> fail "none") kept_text'), /^\d+ : Int$/); await page.mouse.click(700, 60); await frames(300); assert.equal(await say('!trouble'), '"" : String');
  said.push('came back from what no picture could be made with');

  // the world as it is now is saved, and lives on in the copy
  await say('poke 0 (peek 0)');
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), say('ask ask_save 0 0 0')]);
  const copy = path.join(mkdtempSync(path.join(tmpdir(), 'henge-')), 'copy.html'); await download.saveAs(copy); assert.ok(existsSync(copy));
  const second = await open(browser, copy);
  assert.equal(await second.say('mine'), '42 : Int'); assert.equal(await second.say('match find_thing "page 1" with | Some t -> True | None -> False'), 'True : Bool');
  assert.equal(await second.say('add_definition "mine = 100"'), '"mine" : String'); assert.equal(await second.say('mine'), '100 : Int');
  said.push(`saved ${(statSync(copy).size / 1e6).toFixed(1)} MB and went on in the copy`);
  assert.deepEqual(second.errors, []);

  // a small upright window, as on a telephone, with a finger and no keys: a tap into a question brings up those of the
  // device (a field that nobody sees gets the focus); what they write arrives, and what they erase goes; and a tap on
  // nothing puts them away
  const small = await open(browser, FILE, { width: 390, height: 780 }, { hasTouch: true, deviceScaleFactor: 2, ...(name === 'firefox' ? {} : { isMobile: true }) }); await small.frames(600);
  assert.equal(await small.say('!trouble'), '"" : String'); await small.say('go_to_thing "Ask why"'); await small.frames(1500);
  const scale = await small.page.evaluate(() => henge.door.scale), spot = async (dx, dy) => { const [x, y] = (await small.say(`match find (\\((p : Page), _) -> str_eq p.page_name "Ask why") !all_pages with | Some (p, t) -> (match find_map (\\q -> match q with | Alive x y _ _ -> Some (sx (t.tx + u margin + x + u ${dx}) >> 8, sy (t.ty + u margin + y + u ${dy}) >> 8) | _ -> None) p.set_down with | Some c -> c | None -> (0, 0)) | None -> (0, 0)`)).replace(/ : .*$/, '').slice(1, -1).split(', ').map((v) => +v / scale); return [x, y]; };
  const tap = async (dx, dy) => { await small.page.touchscreen.tap(...(await spot(dx, dy))); await small.frames(300); }, shown = () => small.page.evaluate(() => document.activeElement.id === 'keys'), body = () => small.say('match !focus with | Some e -> e.body_text | None -> "nobody writes"');
  assert.equal(await shown(), false); await tap(300, 14); assert.equal(await shown(), true, 'the keys are there'); await small.page.keyboard.insertText(' + 1'); await small.frames(200); assert.equal(await body(), '"6 * 7 + 1" : String');
  if (name === 'chromium') { const cdp = await small.page.context().newCDPSession(small.page); for (const t of ['s', 'su', 'sun', 'sum']) await cdp.send('Input.imeSetComposition', { text: t, selectionStart: t.length, selectionEnd: t.length }); await cdp.send('Input.insertText', { text: 'sum' }); await small.frames(200); assert.equal(await body(), '"6 * 7 + 1sum" : String', 'a word that is corrected while it is written'); await small.page.evaluate(() => { for (let i = 0; i < 3; i++) document.execCommand('delete'); }); await small.frames(200); }
  await small.page.evaluate(() => { for (let i = 0; i < 50; i++) document.execCommand('delete'); }); await small.frames(700); assert.equal(await body(), '"" : String', 'more can be erased than was written with these keys'); await small.page.keyboard.insertText('rev [1, 2]'); await small.frames(200); await tap(750, 16);
  assert.equal(await small.say('head (map (\\(g : Global) -> g.source) (filter (\\(g : Global) -> str_search g.source "rev [1, 2]" 0 > 0 && str_len g.source < 30) !asked_lately))'), '"it =\\n  rev [1, 2]" : String', 'and what those do who have Ctrl and Enter, a tap does');
  await tap(200, 800); assert.equal(await shown(), false, 'the keys are gone'); assert.equal(await small.say('!trouble'), '"" : String'); said.push('wrote on a telephone');
  assert.deepEqual(small.errors, []);
  assert.deepEqual(errors, []);
  console.log(`browser: ${name}: ${said.join('; ')}`);
  await browser.close();
}
