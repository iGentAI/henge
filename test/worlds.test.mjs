// Other worlds: what the quarry finds under other laws, compared with a search written apart from it;
// and a journey to the world of doors and back, by the buttons on the page. There the great circle is
// laid anew, computes the same, and finds its way back; and all that is proved is proved again.
import assert from 'node:assert/strict';
import { wake } from './look.mjs';

const s = wake(1280, 800), raw = (e) => s.say(e), say = (e) => { const r = raw(e); assert.ok(!r.startsWith('!'), `${e.slice(0, 300)}: ${r}`); return r.replace(/ : [^:]*$/, ''); };
const go = (n) => { for (let i = 0; i < n; i++) s.step(); }, click = (x, y) => { s.step([[1, x, y, 0]]); s.step([[2, x, y, 0]]); s.step([[3, x, y, 0]]); }, quoted = (t) => '"' + t.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n') + '"', define = (t) => say(`add_definition ${quoted(t)}`);
s.step([[7, 0, 0, 0]]); s.still(); const t0 = performance.now(), said = [];

// ---------------------------------------------------------------- the quarry

const law = (a, b) => (held, x) => (x + (held ? b : a)) & 3, SIDES = 'WNES', port = (t) => 4 * +t[0] + SIDES.indexOf(t[1]);
const lines_of = (wish) => wish.split(',').map((l) => { const [p, from, , q, to] = l.trim().split(/\s+/); return { p, from, q, to }; });

// Does this element do what was wished for, if states are held so? Light is followed here.
const fulfils = (text, held, wish, f) => {
  const ins = {}, wire = {}; for (const t of text.split(' ')) { if (t[1] === '=') ins[t[0]] = port(t.slice(2)); else wire[port(t)] = t.length === 4 ? t[3] : port(t.slice(3)); }
  const lasting = Object.keys(held).filter((k) => /\d/.test(k)); if (new Set(lasting.map((k) => held[k])).size !== lasting.length) return false;
  return lines_of(wish).every(({ p, from, q, to }) => { let lean = held[from], at = ins[p]; for (let n = 0; n < 99; n++) { const k = at >> 2, out = 4 * k + f((lean >> k) & 1, at & 3); lean ^= 1 << k; at = wire[out]; if (typeof at === 'string') return at === q && lean === held[to]; if (at === undefined) return false; } return false; });
};
// Is there any network of n stones that does it with so many strikes? Nothing is decided before light
// asks for it: a place is tried for whatever is not yet known, and taken back if it leads nowhere.
const there_is = (wish, f, n, most) => {
  const lines = lines_of(wish), known = new Map(), taken = new Set();
  const with_ = (key, values, then) => { if (known.has(key)) return then(known.get(key)); for (const v of values()) { known.set(key, v); if (then(v)) return true; known.delete(key); } return false; };
  const places = () => { const met = new Set([...taken].map((x) => x >> 2)), out = []; let fresh = false; for (let k = 0; k < n; k++) { if (!met.has(k)) { if (fresh) continue; fresh = true; } for (let x = 4 * k; x < 4 * k + 4; x++) if (!taken.has(x)) out.push(x); } return out; };
  const into = (key, then) => known.has(key) ? then(known.get(key)) : places().some((x) => { known.set(key, x); taken.add(x); const r = then(x); if (!r) { taken.delete(x); known.delete(key); } return r; });
  const free_for = (state) => function* () { for (let v = 0; v < 1 << n; v++) if (!/\d/.test(state) || ![...known].some(([k, u]) => k !== 'held ' + state && /^held \d/.test(k) && u === v)) yield v; };
  const line = (i, left) => i === lines.length || with_('held ' + lines[i].from, free_for(lines[i].from), (lean) => into('in ' + lines[i].p, (x) => strike(i, x, lean, left)));
  const strike = (i, x, lean, left) => {
    if (left === 0) return false; const k = x >> 2, out = 4 * k + f((lean >> k) & 1, x & 3), { q, to } = lines[i]; lean ^= 1 << k;
    const leaves = () => { const key = 'held ' + to; if (known.has(key)) return known.get(key) === lean && line(i + 1, left - 1); if (![...free_for(to)()].includes(lean)) return false; known.set(key, lean); if (line(i + 1, left - 1)) return true; known.delete(key); return false; };
    if (known.has(out)) { const goal = known.get(out); return typeof goal === 'string' ? goal === q && leaves() : strike(i, goal, lean, left - 1); }
    if (![...known.values()].includes(q)) { known.set(out, q); if (leaves()) return true; known.delete(out); }
    return into(out, (next) => strike(i, next, lean, left - 1));
  };
  return line(0, most);
};

define('tried_under a b i =\n  let (w : Wish) = nth wishes i\n  let (q : Quarried) = quarry (ruled { if_zero = a, if_one = b }) w.wish_text 2 24\n  (w.wish_text, q.stone_text, q.stone_count, map (\\(c, v) -> [c, v]) q.held_as, q.cases_gone)');
const own = JSON.parse(say('[element_turn, element_cell, element_ask, element_meet, element_gate, element_two_faced]')), table = []; let cases = 0;
for (const [a, b] of [[1, 3], [2, 0], [0, 1], [0, 3], [1, 2], [2, 3], [0, 0], [2, 2]]) {
  const row = []; for (let i = 0; i < 6; i++) {
    const [wish, text, count, held, gone] = JSON.parse('[' + say(`tried_under ${a} ${b} ${i}`).slice(1, -1) + ']'), f = law(a, b); cases += gone;
    if (count) assert.ok(fulfils(text, Object.fromEntries(held.map(([c, v]) => [String.fromCharCode(c), v])), wish, f), `law ${a} ${b}: ${text} does not do ${wish}`);
    // none with fewer stones; and if none was found, there is none (looked for up to 12 strikes here)
    for (let n = 1; n <= (count ? count - 1 : 2); n++) if (4 * n >= new Set(lines_of(wish).map((l) => l.p)).size && 4 * n >= new Set(lines_of(wish).map((l) => l.q)).size) assert.ok(!there_is(wish, f, n, count ? 12 : 9), `law ${a} ${b}: there is one with ${n} stones for ${wish}`);
    if (count) assert.ok(there_is(wish, f, count, 24));
    if (a === 1 && b === 3) assert.equal(text, own[i], 'what the circle is made of'); row.push(count);
  }
  table.push(`${a}${b}: ${row.join('')}`);
}
assert.deepEqual(table, ['13: 112222', '20: 112222', '01: 112220', '03: 112220', '12: 112220', '23: 112220', '00: 100000', '22: 100000']);
said.push(`${(cases / 1e6).toFixed(0)} million cases under eight laws, as a search written apart finds it`);

// ---------------------------------------------------------------- the journey

define('circle_now () = match !the_henge with\n  | Some (s : Show) -> s\n  | None -> fail "no henge"');
define('stones_now () = fold (\\h v -> h * 31 + v) 7 (array_list (circle_now ()).plan.works_of.lean)');
define('work_out text =\n  let h = circle_now ()\n  set_task h text\n  let before = stones_now ()\n  while h.told == "" do shine h 100000\n  (h.told, h.sky_of.day, h.sky_of.strikes_cell.[0], before)');
define('undo_it () =\n  let h = circle_now ()\n  turn_round h\n  while h.backwards do move_on h 100000\n  (h.remark, h.sky_of.day, h.sky_of.strikes_cell.[0], stones_now ())');
define('test_by name = match find (\\(c : Check) -> str_eq c.tested_by name) checks with\n  | Some (c : Check) ->\n    do_check c\n    (c.stage_of, c.says)\n  | None -> (0, "no such test")');
define('plan_now () = fold (\\h v -> h * 31 + v) 7 (array_list the_plan.works.leads)');
define('puzzle_way n =\n  let z = nth puzzles (n - 1)\n  fst (judge z (read_patch z.one_way False))');
const parse = (t) => JSON.parse('[' + t.slice(1, -1) + ']'), settle = () => { for (let k = 1; k < 1e5; k++) { s.step(); if (k % 16 === 0) { assert.equal(say('!trouble'), '""'); if (say('(to_make_again.used, working ())') === '(0, False)') return; } } assert.fail('it does not come to an end'); };
const fallen = () => JSON.parse(say('map (\\(l : Lintel) -> l.lintel_name) (filter (\\(l : Lintel) -> not (still_stands l)) !lintels)'));
define('circle_drawn () = fold (\\h v -> h * 31 + v) 7 (array_list (circle_now ()).corners)');
const here = parse(say('work_out "gcd 1071 462"')), home_plan = say('plan_now ()'), home_circle = say('circle_drawn ()'); assert.deepEqual(here.slice(0, 2), ['21 : Int', 185]); assert.deepEqual(parse(say('undo_it ()')).slice(1), [0, 0, here[3]]); assert.equal(say('(puzzle_way 3, puzzle_way 6)'), '(True, True)');

// the page: it waits until the quarry has found all six, and then offers to go there
s.still(false); say('go_to_thing "Other worlds"'); go(60);
const [px, py] = say('match find (\\((p : Page), _) -> str_eq p.page_name "Other worlds") !all_pages with\n  | Some (p, t) -> (match find_map (\\q -> match q with | Alive x y _ _ -> Some (t.tx + u margin + x, t.ty + u margin + y) | _ -> None) p.set_down with\n    | Some c -> c\n    | None -> (0, 0))\n  | None -> (0, 0)').slice(1, -1).split(', ').map(Number);
const EDGE = 48 | 55 << 8 | 66 << 16, at = (x, y) => s.m.M[0xE00000 + y * s.w + x] & 0xffffff;
// the first button to the right of the small ground, below the words
const offered = () => { const [x0, y0, x1, y1] = say(`(sx (${px} + u 322) >> 8, sy (${py} + u 84) >> 8, sx (${px} + u 420) >> 8, sy (${py} + u 345) >> 8)`).slice(1, -1).split(', ').map(Number); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (at(x, y) === EDGE && at(x + 5, y) === EDGE) return [x + 4, y + 4]; return null; };
let door = null; for (let i = 0; i < 60 && !door; i++) { go(20); door = offered(); } assert.ok(door, 'nobody offers to go there'); assert.equal(say('!trouble'), '""');
click(...door); go(4); s.still(); assert.equal(say('!trouble'), '""'); assert.equal(say('(the_law 0 1, the_law 1 1, way_home)'), '(3, 1, 1)', 'the law is another now');
assert.match(say('match get_global "the_law" with | Some (g : Global) -> g.source | None -> ""'), /^"-- The law\..*the_law s x = \(x \+ 2 \+ s \+ s\) \.&\. 3"$/s, 'and so it stands in the source, below the same remarks');
assert.equal(say('(puzzle_way 1, puzzle_way 3, puzzle_way 6)'), '(True, False, False)', 'what turned light here leads elsewhere now'); settle();

// there
assert.deepEqual(fallen(), ['law_runs_back', 'light_goes_back']); assert.notEqual(say('plan_now ()'), home_plan); assert.notEqual(say('circle_drawn ()'), home_circle); assert.match(say('about_stone (circle_now ()) 5'), /leans widdershins: it holds 0, and sends the next light straight on/);
const there = parse(say('work_out "gcd 1071 462"')); assert.deepEqual(there.slice(0, 2), ['21 : Int', 185]); assert.notEqual(there[2], here[2], 'by other roads'); assert.deepEqual(parse(say('undo_it ()')).slice(1), [0, 0, there[3]], 'and back, with all stones turned over');
for (const c of ['check_roads', 'check_stones', 'check_back', 'check_meaning']) { const [ok, words] = parse(say(`test_by "${c}"`)); assert.equal(ok, 3, `${c}: ${words}`); }
// the small henges were laid again, and the one on the page still counts
s.still(false); say('match find_thing "A program for light" with | Some t -> fly_to t | None -> ()'); go(150); s.still(); assert.equal(say('!trouble'), '""');
assert.equal(say('match filter (\\(t : Small) -> length t.sm_bits == 3) !small_ones with | t :: _ -> (t.sm_stale, t.sm_wrong, map snd t.sm_does) | [] -> (True, "none", [])'), '(False, "", [1, 2, 3, 4, 5, 6, 7, 0])');

// small grounds full of stones: in this world light goes back if all stones are turned over
let seed = 5; const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor(seed / 4294967296 * n); };
define('meadow = read_patch "./." True'); define('on_meadow () = (write_patch meadow, meadow.ticks, map (\\(q : Photon) -> [q.ph_x, q.ph_y, q.ph_h]) (filter (\\(q : Photon) -> q.left_at < 0) meadow.lights))'); define('meadow_lamps () = for i = 0 to len meadow.pieces - 1 do if meadow.pieces.[i] >= 5 then send_from meadow i'); let kinds = 0;
for (let round = 0; round < 4; round++) {
  const rows = []; for (let y = 0; y < 10; y++) { let r = ''; for (let x = 0; x < 14; x++) r += y === 0 || y === 9 || x === 0 || x === 13 ? '.' : '....ooOO()<v'[rnd(12)]; rows.push(r); }
  define(`meadow = read_patch "${rows.join('/')}" True`); const seen = []; for (let i = 0; i < 60; i++) { if (i < 40 && i % 7 < 2) say('meadow_lamps ()'); seen.push(say('on_meadow ()')); say('tick_on meadow'); }
  kinds += new Set(seen).size; say('turn_light meadow'); for (let i = 59; i >= 0; i--) { say('tick_back meadow'); assert.equal(say('on_meadow ()'), seen[i], `meadow ${round}, tick ${i} on the way back`); }
}
assert.ok(kinds > 150, `only ${kinds}`);

// home, where everything is as it was
say('go_to_world ours !home_kit'); settle(); assert.deepEqual(fallen(), []); assert.equal(say('plan_now ()'), home_plan); assert.equal(say('circle_drawn ()'), home_circle); assert.equal(say('(way_home, puzzle_way 3, puzzle_way 6)'), '(0, True, True)');
// (the question is compiled once more, to another place: so light meets other bits on its way, but does the same)
assert.deepEqual(parse(say('work_out "gcd 1071 462"')).slice(0, 2), here.slice(0, 2)); { const [ok, words] = parse(say('test_by "check_compiler"')); assert.equal(ok, 3, words); }
said.push(`in the world of doors gcd takes ${there[1]} days and ${there[2].toLocaleString('en')} strikes (here ${here[2].toLocaleString('en')}), and is undone; two theorems fall there and stand again here`);
console.log(`worlds: ${said.join('; ')}; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
