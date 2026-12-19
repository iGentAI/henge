// Look at a world without a browser: node look.mjs <image dir> then pairs of  expression=>file.png
// Reuses a grown world saved by build (dist/world.bin) so that it is quick.
import { readFileSync } from 'node:fs';
import { Machine } from '../host/machine.js';
import { unpackPages } from '../host/image.js';
import { Stand } from '../build/build.mjs';
import { Past } from '../host/past.js';
import { savePicture } from './png.mjs';
export function wake(w = 1280, h = 800) {
  const m = new Machine(), b = readFileSync(new URL('../dist/world.bin', import.meta.url)), st = JSON.parse(readFileSync(new URL('../dist/world.json', import.meta.url), 'utf8'));
  unpackPages(new Uint8Array(b), m.M); st.registers.forEach((v, i) => { m.R[i] = v; }); m.pc = st.pc; m.icount = st.icount; m.halted = true;
  const past = new Past(m, b); past.moment();
  const s = new Stand(m, w, h, past); s.time = st.time;
  s.recall = () => s.write(65, [0]);                      // in a browser there is no builder who has kept anything
  return s;
}
// All definitions of a world by address, and whose an address is.
export function owners(s) {
  const table = [], count = +s.say('(!the_world).ids.count').split(' ')[0];
  for (let i = 1; i < count; i += 40) table.push(...JSON.parse(s.say(`join "," (map (\\i -> match vec_get (!the_world).ids i with | (g : Global) -> str_concat [g.gname, " ", str_int g.entry, " ", str_int g.code_size]) (range ${i} ${Math.min(count - 1, i + 39)}))`).replace(/ : String$/, '')).split(',').map((l) => { const [name, at, size] = l.split(' '); return { name, at: +at - 4, size: +size }; }));
  const t = table.filter((g) => g.size > 0).sort((a, b) => a.at - b.at);
  return (pc) => { let lo = 0, hi = t.length - 1; while (lo < hi) { const k = (lo + hi + 1) >> 1; if (t[k].at <= pc) lo = k; else hi = k - 1; } return pc >= t[lo].at && pc < t[lo].at + t[lo].size ? t[lo].name : 'routine'; };
}
if (process.argv[1].endsWith('look.mjs')) {
  const s = wake(+(process.env.W || 1280), +(process.env.H || 800)); s.step([[7, 0, 0, 0]]); s.still();
  for (const a of process.argv.slice(2)) {
    const [e, f] = a.split('=>'), t0 = s.m.icount;
    if (e.startsWith('~')) { s.still(false); for (let i = 0; i < +e.slice(1); i++) s.step(); if (f) savePicture(s.m, f); console.log('frame:', ((s.m.icount - t0) / 1e6 / +e.slice(1)).toFixed(1) + 'M instructions'); s.still(); continue; }
    if (e.startsWith('@')) { for (const ev of JSON.parse(e.slice(1))) s.step([ev]); } else if (e) console.log(e, '→', s.say(e));
    s.rest(); s.step();
    if (f) savePicture(s.m, f);
  }
}
