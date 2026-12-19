// Small henges: programs for light made by chance are laid in stone. What light does there is compared
// with what the program says, worked out here by other means; every road is followed by the law alone;
// and light that is sent back undoes what it did.
import assert from 'node:assert/strict';
import { wake } from './look.mjs';

const s = wake(1280, 800), raw = (e) => s.say(e), say = (e) => { const r = raw(e); assert.ok(!r.startsWith('!'), `${e.slice(0, 300)}: ${r}`); return r.replace(/ : [^:]*$/, ''); };
s.step([[7, 0, 0, 0]]); s.still();
let seed = 5; const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor(seed / 4294967296 * n); };
const quoted = (t) => '"' + t.replace(/[\\"]/g, '\\$&') + '"', NAMES = ['a', 'b', 'c', 'd'];

// a program by chance: as text, and as a function on a number that holds the bits
const program = (k) => {
  let budget = 3 + rnd(4);
  const acts = (depth, fixed) => {
    const out = []; let n = 1 + rnd(3);
    while (n-- > 0 && budget > 0) {
      const free = [...Array(k).keys()].filter((b) => !fixed.includes(b)), kind = rnd(depth > 2 ? 4 : 8); budget--;
      if (kind < 2 && free.length) { const b = free[rnd(free.length)]; out.push([`Flip ${NAMES[b]}`, (v) => v ^ (1 << b)]); }
      else if (kind < 4 && free.length) { const b = free[rnd(free.length)], from = [...Array(k).keys()].filter((a) => a !== b); if (!from.length) continue; const a = from[rnd(from.length)]; out.push([`Copy ${NAMES[a]} ${NAMES[b]}`, (v) => v ^ (((v >> a) & 1) << b)]); }
      else if (kind < 7) { const b = rnd(k), yes = acts(depth + 1, [...fixed, b]), no = acts(depth + 1, [...fixed, b]); out.push([`If ${NAMES[b]} ${text(yes)} ${text(no)}`, (v) => run((v >> b) & 1 ? yes : no, v)]); }
      else { const n = 2 + rnd(3), body = acts(depth + 1, fixed); if (body.length) out.push([`Times ${n} ${text(body)}`, (v) => { for (let i = 0; i < n; i++) v = run(body, v); return v; }]); }
    }
    return out;
  };
  const text = (list) => `[${list.map((a) => a[0]).join(', ')}]`, run = (list, v) => list.reduce((v, a) => a[1](v), v), all = acts(0, []);
  return { text: `\\[${NAMES.slice(0, k).join(', ')}] -> ${text(all)}`, run: (v) => run(all, v), long: all.length };
};

say('add_definition "tried = new_small ()"');
say('add_definition "tried_show () = match tried.sm_show with\\n  | Some s -> s\\n  | None -> fail \\"none\\""');
say('add_definition "one_photon () =\\n  let s = tried_show ()\\n  begin_day s\\n  while s.on_wire >= 0 do shine s 1000\\n  bits_now s.plan.works_of tried.sm_bits"');
// every road, by nothing but the stones that stand on the ground
say('add_definition "roads_hold () =\\n  let g = (tried_show ()).plan\\n  stones_on g\\n  for i = 0 to len g.wire_from - 1 do follow_wire g i\\n  clear_ground ()\\n  len g.wire_from"');

let laid = 0, roads = 0, stones = 0, photons = 0; const t0 = performance.now();
for (let n = 0; n < 40; n++) {
  const k = 1 + rnd(4), p = program(k); if (!p.long) continue;
  const r = raw(`lay_program tried ${quoted(p.text)}`); if (/^! That is more than/.test(r)) continue;
  assert.equal(r, '() : Unit', p.text); laid++;
  const does = JSON.parse(say('map (\\(v, r) -> [v, r]) tried.sm_does'));
  assert.deepEqual(does, [...Array(1 << k).keys()].map((v) => [v, p.run(v)]), p.text);
  roads += +say('roads_hold ()'); stones += +say('len (tried_show ()).struck');
  // a few photons one after another, then all of them sent back
  let v = rnd(1 << k); const first = v, m = 1 + rnd(5); say(`set_bits (tried_show ()).plan.works_of tried.sm_bits ${v}`);
  for (let i = 0; i < m; i++) { v = p.run(v); assert.equal(+say('one_photon ()'), v, `photon ${i + 1} of ${p.text} from ${first}`); photons++; }
  say('turn_round (tried_show ())'); say('let s = tried_show ()\nwhile s.backwards do move_on s 1000');
  assert.equal(say('(bits_now (tried_show ()).plan.works_of tried.sm_bits, (tried_show ()).sky_of.day)'), `(${first}, 0)`, `${p.text} sent back`);
  assert.equal(say('sum (filter (\\x -> x != 0) (array_list (tried_show ()).plan.works_of.lean)) == sum (map (\\b -> bit_value (tried_show ()).plan.works_of b * length (stones_of b)) tried.sm_bits)'), 'True', 'nothing but the bits is left');
}
assert.ok(laid > 25, `only ${laid} were laid`);

// what is wrong is said, and nothing is laid
const wrong = [['\\[a] -> [If a [Flip a] []]', /^! With a = \d light loses its way/], ['1 + 1', /^! A program is something like .* but this is of type +Int/], ['\\[a] -> [Flip b]', /^! I do not know the name b/], ['\\[a, b, c, d, e, f, g] -> [Flip a]', /^! Give it one to six bits/], ['\\[a] -> [Times 80 [Flip a]]', /^! That is more than this small ground/]];
for (const [text, said] of wrong) assert.match(raw(`lay_program tried ${quoted(text)}`), said, text);
assert.equal(raw('peek grid_cell'), '0 : Int', 'the grid is put away');

// the one on the page: light sent in with the mouse counts, and sent back counts down
s.still(false); say('match find_thing "A program for light" with | Some t -> fly_to t | None -> ()'); for (let i = 0; i < 150; i++) s.step();
say('add_definition "on_page = match filter (\\\\(t : Small) -> length t.sm_bits == 3 && t.sm_number != tried.sm_number) !small_ones with\\n  | t :: _ -> t\\n  | [] -> fail \\"none\\""');
say('add_definition "page_show () = match on_page.sm_show with\\n  | Some s -> s\\n  | None -> fail \\"none\\""');
const state = () => say('(bits_now (page_show ()).plan.works_of on_page.sm_bits, (page_show ()).sky_of.day, (page_show ()).on_wire < 0)'), press = ([x, y]) => { s.step([[1, x, y, 0]]); s.step([[2, x, y, 0]]); s.step([[3, x, y, 0]]); };
// the buttons stand in a row under the ground: the first three boxes of their colour from the left
const at = (x, y) => s.m.M[0xE00000 + y * s.w + x] & 0xffffff, EDGE = 48 | 55 << 8 | 66 << 16; let row = null;
for (let y = 300; y < 780 && !row; y++) { const xs = []; for (let x = 200; x < 800; x++) if (at(x, y) === EDGE && at(x - 1, y) !== EDGE) xs.push(x); if (xs.length >= 3) row = xs.slice(0, 3).map((x) => [x + 10, y + 6]); }
assert.ok(row, 'there are no buttons'); say('(page_show ()).pace <- 15 << 16');
assert.equal(state(), '(0, 0, True)'); for (let i = 1; i <= 5; i++) { press(row[0]); for (let j = 0; j < 400 && !(i === +say('(page_show ()).sky_of.day') && state().endsWith('True)')); j++) s.step(); assert.equal(state(), `(${i}, ${i}, True)`); }
press(row[2]); for (let j = 0; j < 900 && say('(page_show ()).backwards') === 'True'; j++) s.step(); assert.equal(state(), '(0, 0, False)'); assert.equal(say('!trouble'), '""');
console.log(`small: ${laid} programs for light laid with ${stones} stones and ${roads} roads, all as they should be; ${photons} photons, and all of them back; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
