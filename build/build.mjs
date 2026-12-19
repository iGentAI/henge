// Builds dist/henge.html.
//
//   0. a machine of its own surveys the ground for the stones, unless that is kept already;
//   1. stage0 runs the Sarsen compiler, which compiles the runtime, the compiler itself and
//      the door (chapters 00 to 08) into a first image;
//   2. that image boots and compiles every chapter, these included, on the machine; the new
//      world takes over, lays out the plain, and paints its first pictures (see Young in
//      host/copy.js: a world can take this step, and the one before it, by itself);
//   3. that moment is frozen, packed, and written into one HTML file with the host.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { Script } from 'node:vm';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { load, compilerChapters, chapters, toList } from '../boot/run0.js';
import { encode } from '../host/codepage.js';
import { Machine } from '../host/machine.js';
import { answers, readText } from '../host/door.js';
import { Copy, Young } from '../host/copy.js';
import { toBase64 } from '../host/image.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEPT = path.join(ROOT, 'dist/kept');
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');

// Long computations that always give the same result are kept between builds, in files by their names.
export const keeper = {
  file(name) { mkdirSync(KEPT, { recursive: true }); return path.join(KEPT, name); },
  get(name) { const f = this.file(name); if (!existsSync(f)) return null; const b = readFileSync(f); return new Int32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); },
  set(name, w) { writeFileSync(this.file(name), Buffer.from(w.buffer, w.byteOffset, w.byteLength)); },
};

const texts = (list) => toList(list.map((c) => [c.name, encode(c.text)]));

// An image of these chapters, with the text of all of them in it; `needed` as in Compiler
function image(list, main, needed = []) {
  const { env: E } = load(compilerChapters()); E.only_needed.v = toList(needed);
  try { const world = E.build_image(texts(list), main); E.embed_sources(texts(chapters())); return { mem: E.MEM, world }; } catch (e) { if (e.t === 0 && typeof e.f0 === 'string') throw new Error(E.explain(e.f0)); throw e; }
}

export function firstImage(log = console.log) {
  const t = performance.now(), { mem, world } = image(chapters().filter((c) => /^0[0-8]-/.test(c.file)), 'henge_main');
  log(`stage 1: ${world.$ids.$count} definitions, ${mem[22] - 0x4000} words, ${(performance.now() - t).toFixed(0)} ms`);
  return { mem, world };
}

// The survey takes more room than a finished world has left, and always comes out the same for
// the same plan and surveyor; so it is made apart, and kept (see `ground_for` in Wiring).
export function surveyGround(log = console.log) {
  const t = performance.now(), m = new Machine(); m.M.set(image(chapters().filter((c) => !/^90-/.test(c.file)), 'survey_main', ['runtime']).mem); new Stand(m).settle();
  log(`stage 0: the ground is surveyed, ${(m.icount / 1e6).toFixed(0)}M instructions, ${(performance.now() - t).toFixed(0)} ms`);
}

// Drives a machine without a browser.
export class Stand {
  constructor(m, w = 1280, h = 800, past = null) { this.m = m; this.w = w; this.h = h; this.past = past; this.time = 0; this.clock = null; this.asks = []; }
  write(at, words) { if (this.past) this.past.write(at, words); else this.m.M.set(words, at & 0xffffff); }
  // run until the machine wants a frame (1) or waits (2); returns the request
  step(events = [], ms = 16) {
    this.time += ms;
    for (const [at, words] of answers({ time: this.time, clock: this.clock ?? 1797000000 + (this.time / 1000 | 0), zone: 0, w: this.w, h: this.h, scale: 256, events })) this.write(at, words);
    return this.settle();
  }
  settle() {
    for (;;) {
      if (this.watch) while (this.m.run(19997, true), !this.m.halted) this.watch(this.m.pc);       // for the profiler
      else this.m.run(4e11);
      if (!this.m.halted) throw new Error('the machine is still running');
      const what = this.m.M[64];
      if (what === 1 || what === 2) { if (this.past) this.past.moment(); return what; }
      const [a, b, c] = this.m.M.subarray(65, 68);
      if (what === 3) { if (this.past) this.past.codeReplaced(a, b); else this.m.invalidate(a, b); }
      else if (what === 8 && this.past) this.write(65, this.past.answer(a, b, c, this.m.M[68], this.m.M[69]));
      else if (what === 7 && this.past) this.write(65, this.past.showPicture(a));
      else if (what === 9 && this.past) { if (a < 0) this.past.becomeSupposed(); else this.past.returnTo(a); this.past.moment(); this.away = null; return 1; }
      else if (what === 5) throw new Error('the machine stopped: ' + readText(this.m, this.m.M[65]));
      else if (what === 13) console.log('  ' + readText(this.m, this.m.M[65]));
      else if (what === 14) this.recall(this.m.M[65], this.m.M[66], this.m.M[67]);
      else if (what === 15) this.keep(this.m.M[65], this.m.M[66], this.m.M[67]);
      else if (what === 12) this.replied = readText(this.m, this.m.M[65]);
      // a copy of the machine goes on whenever somebody asks after it
      else if (what === 17) { const free = !this.away || this.away.state > 0; if (free) this.away = new Copy(this.m.M, this.m.R, a, b); this.write(65, [free ? 1 : 0]); }
      else if (what === 18) { const w = this.away; if (w) w.some(4e8); this.write(65, w ? [w.state, w.words ? w.words.length : 0, w.far] : [3, 0, 0]); }
      else if (what === 19) { const w = this.away; if (w && w.words) this.write(a, w.words); if (w && w.young) this.raised = w.young; this.away = null; }
      else if (what === 22) this.away = null;
      else this.asks.push([what, this.m.M[65], this.m.M[66], this.m.M[67]]);
    }
  }
  recall(key, at, n) { const w = keeper.get(readText(this.m, key)); if (n && w) this.write(at, w); else this.write(65, [w ? w.length : 0]); }
  keep(key, at, n) { keeper.set(readText(this.m, key), this.m.M.slice(at & 0xffffff, (at & 0xffffff) + n)); }
  say(text) { this.replied = null; this.step([{ say: text }]); return this.replied; }
  // a moving world never rests; hold it still first
  still(yes = true) { return this.say(`stillness := ${yes ? 'True' : 'False'}`); }
  rest(limit = 2000) { let k = 0; while (this.step() === 1) if (++k > limit) throw new Error('the machine does not come to rest'); return k; }
}

export function growWorld(image, log = console.log) {
  const t = performance.now(), y = new Young(image, keeper, (s) => log('  ' + s));
  while (!y.ready) { y.some(1e10); if (y.wrong !== null) throw new Error('the machine stopped: ' + y.wrong); }
  log(`stage 2: the machine compiled its world in ${(y.m.icount / 1e6).toFixed(0)}M instructions, ${(performance.now() - t).toFixed(0)} ms`);
  return y;
}

// The host modules as one plain script. They share one scope there, so a name used in two of
// them would keep the page from starting: the script is parsed here to find out in time. The same
// text serves in a thread that a copy of the machine runs in (see host/copy.js).
export function bundleHost() {
  const files = ['codepage', 'machine', 'copy', 'past', 'door', 'image', 'start'];
  const script = `(() => {\n'use strict';\n` + files.map((f) => read(`host/${f}.js`).replace(/^import .*$/gm, '').replace(/^export /gm, '').replace(/^'use strict';$/gm, '')).join('\n') + '\nif (typeof document === "undefined") elsewhere(); else start();\n})();';
  new Script(script);
  return script;
}

export function writePage(young, file, log = console.log) {
  const { pages, state } = young.asFile(), image = toBase64(deflateRawSync(pages, { level: 9 }));
  const elsewhere = read('host/henge.c').trimEnd(); if (elsewhere.includes('-->')) throw new Error('the program in C would end the remark that it stands in');
  const html = read('host/page.html').replace('@ELSEWHERE@', () => elsewhere).replace('@STATE@', () => JSON.stringify(state)).replace('@IMAGE@', () => image).replace('@HOST@', () => bundleHost());
  mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, html);
  writeFileSync(path.join(path.dirname(file), 'world.bin'), pages);   // for the tests
  writeFileSync(path.join(path.dirname(file), 'world.json'), JSON.stringify({ registers: state.registers, pc: state.pc, icount: state.icount, time: 16 * young.pictures }));
  log(`wrote ${path.relative(process.cwd(), file)}: ${(html.length / 1e6).toFixed(2)} MB (image ${(pages.length / 1e6).toFixed(1)} MB unpacked, ${state.warm.length} warm regions)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  surveyGround();
  const y = growWorld(firstImage().mem); writePage(y, path.join(ROOT, 'dist/henge.html'));
  // the world must know its own beginnings after taking over from its parent (asked only now: so nothing of this is in the file)
  const s = new Stand(y.m); s.time = 16 * y.pictures; s.still();
  for (const [q, want] of [['[True, False]', '[True, False] : List Bool'], ['Some (1 :: [])', 'Some [1] : Maybe (List Int)'], ['length (filter (\\(k, v) -> str_len k == 0) (tbl_list (!the_world).types))', '0 : Int']]) { const got = s.say(q); if (got !== want) throw new Error(`the world is damaged: ${q} gave ${got}`); }
}
