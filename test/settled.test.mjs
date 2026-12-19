// What was alive when the world was finished counts as marked for good, and only what can be
// changed is looked into (see `begin_marks` in Runtime). Here the finished world is put to
// work, things old and new are changed, and after a collection a second, plain marker goes
// through everything: whatever it reaches must have been marked by the first.
import assert from 'node:assert/strict';
import { wake } from './look.mjs';

const LOW = 0x100000, MID = 0x700000, HIGH = 0xC00000;

// blocks that can be reached and are not marked, without those made since the last collection
function strays(m) {
  const M = m.M, seen = new Uint8Array(HIGH), from = new Int32Array(HIGH), list = [], bad = []; let count = 0;
  const marked = (a) => (M[0xD00000 + (a >>> 5)] >>> (a & 31)) & 1, sweep = M[24];
  const visit = (w, by) => { if (w >= 0) return; const a = w & 0x7fffffff; if (a < MID ? a < LOW || (M[a] >>> 0) >= 0x80000 : a >= HIGH || a & 511) return; if (!seen[a]) { seen[a] = 1; from[a] = by; list.push(a); } };
  const follow = () => { while (list.length) { const a = list.pop(), h = M[a], tag = h & 255; if (tag === 255) continue; count++; if (!marked(a) && a >= sweep && (a < MID || a < M[49])) bad.push(a); if (tag < 251) for (let i = 1, n = Math.min(h >>> 10, HIGH - a - 1); i <= n; i++) visit(M[a + i], a); } };
  for (let a = m.R[14] & 0xffffff; a < M[19]; a++) { visit(M[a], 0); follow(); }
  for (let a = 16; a < 0x4000; a++) { visit(M[a], 0); follow(); }
  return { count, bad, way: (a) => { const out = []; for (let b = a, k = 0; b && k < 8; k++, b = from[b]) out.push(`${b.toString(16)}[${M[b] >>> 10},${M[b] & 1023}]`); return out.join(' <- '); } };
}

const s = wake(), M = s.m.M, t0 = [];
const collect = (after) => {
  const before = M[25], count = s.m.icount; s.say('collect_now ()'); assert.ok(M[25] > before); t0.push((s.m.icount - count) / 1e6);
  const r = strays(s.m); assert.equal(r.bad.length, 0, `${after}: given away though in use: ${r.bad.slice(0, 3).map(r.way).join('\n')}`); return r.count;
};
assert.ok(M[54] < 0, 'nothing was allowed to stay'); const settled = M[55];
const first = collect('at the beginning');
const work = [
  'add_definition "older = ref [1, 2, 3]"', 'older := 4 :: !older', 'add_definition "rabbits n = if n < 2 then n else rabbits (n - 1) + rabbits (n - 2)"', 'rabbits 15',
  'add_definition "rabbits n = if n < 2 then 1 else rabbits (n - 1) + rabbits (n - 2)"', 'rabbits 15', 'go_to_thing \"Ask why\"', 'go_to_stop 9', 'let_be "turf = rgb 40 10 10"', 'length (filter (\\l -> str_len l > 40) (split_lines (snd (head (stored_sources ())))))',
];
for (const w of work) { s.say(w); for (let k = 0; k < 12; k++) s.step(); collect(w); }
assert.equal(s.say('!older'), '[4, 1, 2, 3] : List Int'); assert.equal(s.say('rabbits 15'), '987 : Int');
// when room runs out, everything is looked at again, and life goes on
s.say('add_definition "heap = ref [words 0]"'); let k = 0; while (M[54] !== 0 && k++ < 60) s.say('heap := words 400000 :: !heap');
assert.equal(M[54], 0, 'room never ran out'); assert.match(s.say('length !heap'), /^\d+ : Int$/); s.say('heap := []'); collect('after room had run out'); assert.equal(s.say('rabbits 15'), '987 : Int');
t0.sort((a, b) => a - b);
console.log(`settled: ${settled} of the blocks that stay can be changed; nothing that is in use is given away (${first} blocks); a collection takes ${t0[t0.length >> 1].toFixed(0)}M instructions instead of ${t0[t0.length - 1].toFixed(0)}M`);
