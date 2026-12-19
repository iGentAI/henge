// Everything follows: when a definition is changed, whatever was made with it is made again. Values,
// pages and letters at once; theorems are proved again in the background, and fall if they are not so
// any more. What is set right stands again.
import assert from 'node:assert/strict';
import { wake } from './look.mjs';

const s = wake(1280, 800), raw = (e) => s.say(e), say = (e) => { const r = raw(e); assert.ok(!r.startsWith('!'), `${e.slice(0, 300)}: ${r}`); return r.replace(/ : [^:]*$/, ''); };
s.step([[7, 0, 0, 0]]); s.still();
const quoted = (t) => '"' + t.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n') + '"';
// (long texts are cut short when they are shown, so they are asked for piece by piece)
const source = (n) => { const g = `(match get_global "${n}" with | Some (g : Global) -> g.source | None -> fail "no such thing")`, size = +say(`str_len ${g}`); let out = ''; for (let i = 0; i < size; i += 500) out += JSON.parse(say(`str_sub ${g} ${i} ${Math.min(500, size - i)}`)); return out; };
const change = (n, text) => raw(`redefine (match get_global "${n}" with | Some g -> g | None -> fail "no such thing") ${quoted(text)}`);
const changed = (n, f) => { const was = source(n), now = f(was); assert.notEqual(now, was, n); assert.match(change(n, now), /^\d+ : Int$/); return () => assert.match(change(n, was), /^\d+ : Int$/); };
const at_rest = () => say('(to_make_again.used, working ())') === '(0, False)', settle = () => { for (let k = 1; k < 1e5; k++) { s.step(); if (k % 16 === 0 && at_rest()) return; } assert.fail('it does not come to an end'); };
const reason = (n) => JSON.parse(say(`match lintel_named "${n}" with | Some (l : Lintel) -> one_line l.lintel_fell 200 | None -> fail "none"`)), all = +say('length !lintels');
const down = () => { const n = +say('length (filter (\\(l : Lintel) -> not (still_stands l)) !lintels)'), out = []; for (let i = 0; i < n; i += 20) out.push(...JSON.parse(say(`take 20 (drop ${i} (map (\\(l : Lintel) -> l.lintel_name) (filter (\\(l : Lintel) -> not (still_stands l)) !lintels)))`))); return out; };
const t0 = performance.now(), said = [], tell = (t) => { if (process.argv[2]) console.log(((performance.now() - t0) / 1000).toFixed(0) + ' s', t, `(${(s.m.icount / 1e9).toFixed(0)}G)`); };
assert.deepEqual(down(), []);

// ---------------------------------------------------------------- values, pages, letters
{
  const colours = 'match find (\\((p : Page), _) -> str_eq p.page_name "The law") !all_pages with | Some (p, _) -> exists (\\q -> match q with | Words _ _ _ _ c _ _ -> c == bone | _ -> False) p.set_down | None -> fail "no page"';
  const back = changed('bone', () => 'bone = rgb 9 200 30'); assert.equal(say('code_plain == rgb 9 200 30'), 'True', 'a colour made of another follows it'); assert.equal(say(colours), 'True', 'pages follow');
  back(); assert.equal(say('(code_plain == bone, bone == rgb 226 221 208)'), '(True, True)'); assert.equal(say(colours), 'True');
  // a page keeps what lives on it, though it is set again
  const widget = 'match find (\\((p : Page), _) -> str_eq p.page_name "The law") !all_pages with | Some (p, _) -> sum (map (\\q -> match q with | Alive _ _ _ w -> addr w | _ -> 0) p.set_down) | None -> 0', was = say(widget), high = say('match find_thing "The law" with | Some t -> t.th | None -> 0');
  const back2 = changed('typeset', (t) => t.replaceAll('(u 17) (u 26)', '(u 20) (u 30)')); assert.equal(say(widget), was); assert.ok(+say('match find_thing "The law" with | Some t -> t.th | None -> 0') > +high, 'larger letters make a page longer');
  back2(); assert.equal(say('match find_thing "The law" with | Some t -> t.th | None -> 0'), high);
  const wide = +say('text_units "iiii" 0 4'), back3 = changed('make_letter', (t) => { const u = t.replace(/advance = w\b/, 'advance = w * 2'); return u === t ? t.replace(/\bw,/, 'advance = 2 * w,') : u; }); assert.equal(+say('text_units "iiii" 0 4'), wide * 2, 'letters follow'); back3(); assert.equal(+say('text_units "iiii" 0 4'), wide);
  assert.equal(say('!trouble'), '""'); said.push('colours, pages and letters follow');
}

// ---------------------------------------------------------------- what cannot be is refused
tell('values, pages and letters follow');
{
  say('add_definition "five = 5"'); say('add_definition "ten = 10 / five"'); say('add_definition "ten_more x = ten + x"'); assert.equal(say("ten_more 1"), '3');
  assert.match(raw('add_definition "five = 0"'), /^! then ten could not be computed any more: division by zero/); assert.equal(say('(five, ten, ten_more 1)'), '(5, 2, 3)'); assert.match(source('five'), /= 5/);
  assert.match(raw('add_definition "five = 5 / 0"'), /^! division by zero/); assert.equal(say('(five, ten, ten_more 1)'), '(5, 2, 3)');
  say('add_definition "five = 2"'); assert.equal(say('(five, ten, ten_more 1)'), '(2, 5, 6)');
}

// ---------------------------------------------------------------- theorems
tell('what cannot be is refused');

// Euclid with its remainder the other way round: its code does what the text says, as before; but the
// text does not find common divisors any more.
{
  const back = changed('euclid', (t) => t.replace('urem a b', 'urem b a')); settle(); assert.deepEqual(down(), ['euclid_ends', 'euclid_by_light']); assert.match(reason('euclid_by_light'), /^Its proof rests on \[\[theorem:euclid_ends\|/);
  back(); settle(); assert.deepEqual(down(), []);
}
tell('Euclid');
// another law of light: what speaks of light falls, what speaks of numbers and lists does not; and a
// theorem proved by hand falls with them
{
  say('add_definition "by_hand = { to_show = tru, said_so = \\"\\", standings = [], offers = [], outcome = \\"\\", went_well = True, done_by = None, statement_line = new_editor \\"\\" True, puzzle_at = 0 - 1 }"');
  say('begin_proof by_hand "turn (~s) (turn s (turn (~s) x)) = turn (~s) x"'); say('match find (\\(m : Move) -> str_eq m.move_says "try all values") by_hand.offers with | Some m -> make_move by_hand m | None -> fail "no such move"');
  for (let i = 0; i < 12 && say('is_none by_hand.done_by') === 'True'; i++) say('match find (\\(m : Move) -> str_eq m.move_says "what all of this means") by_hand.offers with | Some m -> make_move by_hand m | None -> (match find (\\(m : Move) -> str_eq m.move_says "what turn means") by_hand.offers with | Some m -> make_move by_hand m | None -> fail "no such move")');
  say('set_up_stone by_hand'); assert.equal(say('length !lintels'), String(all + 1));
  assert.equal(say('(turned_by 4 2, turned_by 3 2)'), '(3, 1)'); const lost = 'match !the_henge with | Some h -> (set_task h "1 + 1"; h.going <- True; shine h 20000000; h.told) | None -> ""'; assert.equal(say(lost), '"2 : Int"');
  const back = changed('the_law', (t) => t.replace('x + 1 + s + s', 'x + 1')); assert.equal(say('(turned_by 4 2, turned_by 3 2)'), '(1, 1)', 'on the small grounds light goes by the new law'); assert.equal(say(lost), '"! light has lost its way"', 'and in the great circle'); assert.match(say('!what_follows'), /being proved again/); settle(); const d = down(); assert.ok(d.length > 100, `only ${d.length}`);
  for (const n of ['law_runs_back', 'light_goes_back', 'adder_works', 'henge_runs', 'euclid_by_light', 'shown 1']) assert.ok(d.includes(n), n); for (const n of ['rev_rev', 'mul_comm', 'nothing_is_lost', 'stones_add', 'product_is_right', 'euclid_code', 'euclid_ends']) assert.ok(!d.includes(n), n);
  tell(`another law: ${d.length} fell`);
  // whoever asks is told why; and what was true is still true of the old words
  say('match lintel_named "law_runs_back" with | Some l -> open_proof l | None -> ()'); s.step(); s.step(); assert.equal(say('match lintel_named "law_runs_back" with | Some l -> show_term (said l.lintel_thm) | None -> ""'), '"turn·1 (¬s) (turn·1 s x) = x"'); assert.equal(say('show_term (statement "turn·1 (¬s) (turn·1 s x) = turn s x")'), '"turn·1 (¬s) (turn·1 s x) = turn s x"'); say('close_proof ()');
  back(); settle(); assert.deepEqual(down(), []); assert.equal(say(lost), '"2 : Int"');
  tell('and stand again');
  // a world in a mirror: there, too, nothing is lost; but these elements were not made for it
  const back2 = changed('the_law', (t) => t.replace('x + 1 + s + s', 'x + 3 + s + s')); settle(); const m = down(); for (const n of ['law_runs_back', 'nothing_is_lost', 'light_goes_back', 'turn_flips']) assert.ok(!m.includes(n), n); for (const n of ['cell_exchanges', 'henge_runs']) assert.ok(m.includes(n), n); back2(); settle(); assert.deepEqual(down(), []);
  said.push(`with another law ${d.length} of ${all} theorems fall, and stand again with the old one`);
  say('lintels := take ' + all + ' !lintels');
}
tell('a world in a mirror');
// something is changed while theorems are still being proved again
{
  const back = changed('element_cell', (t) => t.replace('0W>a', '0W>b').replace('0S>b', '0S>a')); for (let i = 0; i < 12; i++) s.step(); assert.ok(!at_rest()); back(); settle(); assert.deepEqual(down(), []);
}
tell('a change while others are followed');
// a proof that is spoilt, a statement that is wrong, and one that is put otherwise
{
  const back = changed('rev_rev', (t) => t.replace('rev_append, ', '')); settle(); assert.deepEqual(down(), [], 'what was proved once need not be proved again'); back(); settle();
  const back2 = changed('rev_rev', (t) => t.replace('"rev (rev xs) = xs"', '"rev (rev xs) = rev xs"')); settle(); assert.deepEqual(down(), ['rev_rev']); back2(); settle(); assert.deepEqual(down(), []);
}
tell('proofs and statements');
// the same function in other words: everything that speaks of it is proved again, and stands
{
  const back = changed('append', () => 'append : List a -> List a -> List a\nappend xs ys = match xs with\n  | x :: r -> x :: append r ys\n  | [] -> ys'); settle(); assert.deepEqual(down(), []); const n = +say('length !looked_at');
  assert.match(say('map (\\(l : Lintel) -> l.lintel_fell) !lintels == map (\\l -> "") !lintels'), /True/); back(); settle(); assert.deepEqual(down(), []); said.push(`append in other words: ${n} looked at`);
}
assert.equal(+say('length !lintels'), all); assert.equal(say('!trouble'), '""');
console.log(`follow: ${said.join('; ')}; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
