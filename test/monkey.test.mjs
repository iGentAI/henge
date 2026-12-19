// A monkey: somebody who clicks, types, drags and turns the wheel at random, with a liking for what looks like
// a button or a link. Nothing may get into trouble by that, no frame may take without end, and in the end
// the world has to answer as before. For longer:  node test/monkey.test.mjs <seed> <frames> <width> <height>
import assert from 'node:assert/strict';
import { wake } from './look.mjs';

const [seed0, frames, W, H] = [1, 1500, 1280, 800].map((v, i) => +(process.argv[2 + i] || v)), t0 = performance.now();
let seed = seed0 * 7919 + 13; const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor(seed / 4294967296 * n); }, pick = (a) => a[rnd(a.length)];
const s = wake(W, H), M = s.m.M, BUTTON = 48 | 55 << 8 | 66 << 16, LINK = 122 | 176 << 8 | 214 << 16, deeds = [];
const run = s.m.run.bind(s.m); s.m.run = (n, exact) => run(Math.min(n, 6e10), exact);   // (more than that for one frame is taken for endless)
let most = 0, done = 0; const step = (events) => { const a = s.m.icount; s.step(events); done++; most = Math.max(most, s.m.icount - a); }, rest = (n) => { for (let i = 0; i < n; i++) step(); };

// a point of this colour, if one is found soon
const point_of = (colour) => { for (let i = 0; i < 4000; i++) { const x = rnd(W), y = rnd(H); if ((M[0xE00000 + y * W + x] & 0xffffff) === colour) return [x, y]; } return [rnd(W), rnd(H)]; };
const press = (x, y, button) => { step([[1, x, y, 0]]); step([[2, x, y, button]]); step([[3, x, y, button]]); };
const type = (text) => { for (const c of text) step([[5, c === '\n' ? 13 : /[a-z0-9]/i.test(c) ? c.toUpperCase().charCodeAt(0) : 0, c === '\n' ? 0 : c.charCodeAt(0), 0]]); };

s.step([[7, 0, 0, 0]]);
const stops = JSON.parse(s.say('map (\\(q : Stop) -> q.stop_name) (tail !the_walk)').replace(/ : List String$/, '')).map((n) => 'thing:' + n);
const places = [...stops, 'place:everything', 'place:the avenue', 'thing:henge', 'thing:trilithons', 'thing:puzzle 6', 'thing:source:ink', 'def:rev', 'def:the_law', 'code:mulq', 'theorem:adder_works', 'theorem:rev_rev', 'thing:How to write it', 'thing:How to paint', 'thing:Dust that comes back', 'thing:Ripples', 'thing:Life', 'thing:A coast without end', 'thing:A carillon', 'thing:The sky'];
const texts = ['1 + 1', 'rev [1, 2]', '(', 'let x = 2\nx', '"', 'turf', 'n', 'xs ++ [] = xs', 'List a -> Int', 'range 1 5', '\\x y -> box x y (x + u 50) (y + u 50) gold 256'];
const keys = [[13, 0, 2], [27, 0, 0], [8, 0, 0], [13, 0, 0], [32, 32, 0], [65, 97, 2], [90, 122, 2], [37, 0, 0], [39, 0, 0], [38, 0, 0], [40, 0, 0], [33, 0, 0], [34, 0, 0], [9, 0, 0], [0, 47, 0], [0, 119, 0], [46, 0, 0]];

while (done < frames) {
  // (so that everything is visited, the monkey is carried to another place now and then)
  if (rnd(40) === 0) { const p = pick(places); deeds.push('go to ' + p); s.say(`(curtain := None; follow "${p}")`); rest(60); }
  const what = rnd(100), at = what < 45 ? point_of(BUTTON) : what < 60 ? point_of(LINK) : [rnd(W), rnd(H)];
  if (what < 72) { deeds.push(`click ${at}`); press(...at, 0); }
  else if (what < 76) { deeds.push(`right button ${at}`); press(...at, 2); rest(6); }
  else if (what < 82) { const to = [rnd(W), rnd(H)]; deeds.push(`drag ${at} to ${to}`); step([[2, ...at, 0]]); for (let i = 1; i <= 5; i++) step([[1, at[0] + Math.trunc((to[0] - at[0]) * i / 5), at[1] + Math.trunc((to[1] - at[1]) * i / 5), 0]]); step([[3, ...to, 0]]); }
  else if (what < 87) { const by = (rnd(2) ? 1 : -1) * (40 + rnd(400)); deeds.push(`wheel ${at} ${by}`); step([[4, ...at, by]]); }
  else if (what < 93) { const t = pick(texts); deeds.push(`type ${JSON.stringify(t)}`); type(t); }
  else { const k = pick(keys); deeds.push(`key ${k}`); step([[5, ...k]]); }
  rest(1 + rnd(8));
  const trouble = s.say('!trouble');
  if (/^"What you ask about is outside the window/.test(trouble)) s.say('trouble := ""');
  assert.equal(s.say('!trouble'), '"" : String', `frame ${done}, after ${deeds.slice(-12).join('; ')}`);
  // (what would take minutes is let go)
  if (rnd(30) === 0 && s.say('away.away_doing').startsWith('"raises')) s.say('let_copy_go ()');
}
assert.equal(s.say('(6 * 7, rev [1, 2, 3])'), '(42, [3, 2, 1]) : (Int, List Int)');
console.log(`monkey: ${deeds.length} deeds at random in ${done} frames of ${W} x ${H}, and nothing in trouble; the dearest frame took ${(most / 1e6).toFixed(0)}M instructions; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
