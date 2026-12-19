// Proving by hand: every puzzle can be solved with the moves that are offered, the kernel
// agrees, what was proved can be used, and what is false cannot be proved.
import assert from 'node:assert/strict';
import { wake } from './look.mjs';

const s = wake(); s.step([[7, 0, 0, 0]]); s.still();
const val = (r) => { assert.ok(!r.startsWith('!'), r); return r.replace(/ : [^"]*$/, ''); };
const str = (r) => JSON.parse(val(r));
s.say('add_definition "my_bench = { to_show = tru, said_so = \\"\\", standings = [], offers = [], outcome = \\"\\", went_well = True, done_by = None, statement_line = new_editor \\"\\" True, puzzle_at = 0 - 1 }"');
const offers = () => { const out = [], n = +val(s.say('length my_bench.offers')); for (let i = 0; i < n; i += 6) out.push(...str(s.say(`map (\\(m : Move) -> one_line m.move_says 70) (take 6 (drop ${i} my_bench.offers))`))); return out; };
const open = () => +val(s.say('match my_bench.standings with | (t : Standing) :: _ -> length t.open_now | [] -> 0 - 1'));
const begin = (t) => s.say(`begin_proof my_bench ${JSON.stringify(t)}`);
const goal = () => str(s.say('match my_bench.standings with | (t : Standing) :: _ -> (match t.open_now with | g :: _ -> show_goal_briefly g | [] -> "nothing") | [] -> "no proof"'));
const play = (want) => { const all = offers(), i = all.findIndex((m) => m.startsWith(want)); assert.ok(i >= 0, `"${want}" is not offered for: ${goal()}\n   but: ${all.join(' | ')}`); s.say(`make_move my_bench (nth my_bench.offers ${i})`); };

const solutions = {
  'p ∧ q ⇒ q ∧ p': ['suppose the first part', 'use what is given'],
  'xs ++ [] = xs': ['go through all kinds of xs', 'what ++', 'what ++', 'use what is given'],
  'n + 0 = n': ['go through all kinds of n', 'what +', 'what +', 'use what is given'],
  '(xs ++ ys) ++ zs = xs ++ (ys ++ zs)': ['go through all kinds of xs', 'what ++', 'what ++', 'use what is given'],
  'length (xs ++ ys) = length xs + length ys': ['go through all kinds of xs', 'what all of this means', 'what all of this means', 'use what is given'],
  'map f (xs ++ ys) = map f xs ++ map f ys': ['go through all kinds of xs', 'what all of this means', 'what all of this means', 'use what is given'],
  'm + n = n + m': ['go through all kinds of m', 'what +', 'n + 0 = n', 'what +', 'm + Suc n', 'use what is given'],
  'every p (xs ++ ys) ⇔ every p xs ∧ every p ys': ['go through all kinds of xs', 'what all of this means', 'what all of this means', 'use what is given', 'it follows by logic alone'],
  'length (rev xs) = length xs': ['go through all kinds of xs', 'rev [] = []', 'rev (x :: xs)', 'length (xs ++ ys)', 'what length', 'use what is given', 'm + Suc n', 'n + 0 = n'],
  'turn (¬s) (turn s x) = x': ['try all values', 'what turn means'],
  'rev (xs ++ ys) = rev ys ++ rev xs': ['go through all kinds of xs', 'what ++', 'rev [] = []', 'xs ++ [] = xs', 'what ++', 'rev (x :: xs)', 'use what is given', '(xs ++ ys) ++ zs'],
  'rev (rev xs) = xs': ['go through all kinds of xs', 'rev [] = []', 'rev (x :: xs)', 'rev (xs ++ ys)', 'use what is given', 'what all of this means', 'what all of this means'],
};
let moves = 0;
for (const p of str(s.say('to_try'))) {
  begin(p); assert.ok(solutions[p], `a solution for ${p}`);
  for (const m of solutions[p]) { if (open() === 0) break; play(m); moves++; assert.equal(val(s.say('my_bench.went_well')), 'True', s.say('my_bench.outcome')); }
  assert.equal(open(), 0, `${p}: still to show ${goal()}`); assert.match(s.say('my_bench.outcome'), /Proved/);
  assert.equal(val(s.say(`match my_bench.done_by with | Some th -> same_term (said th) (statement ${JSON.stringify(p)}) && assumed th == [] | None -> False`)), 'True', p);
}
// a new theorem is set up, stands among the others, and can be used in the next proof
begin('length (rev xs) = length xs'); for (const m of solutions['length (rev xs) = length xs']) if (open() > 0) play(m);
const before = +val(s.say('length !lintels')); s.say('set_up_stone my_bench'); assert.equal(+val(s.say('length !lintels')), before + 1); assert.equal(val(s.say('is_set_up my_bench')), 'True');
begin('length (rev xs ++ ys) = length xs + length ys'); play('length (xs ++ ys)'); play('length (rev xs) = length xs'); assert.equal(open(), 0);
s.say('match find (\\(l : Lintel) -> str_eq l.lintel_name "shown 1") !lintels with | Some l -> open_proof l | None -> ()'); s.step(); s.step(); assert.equal(val(s.say('is_none !the_proof')), 'False'); s.say('close_proof ()');

// what is false stays open, whatever one does; and nonsense is refused
for (const wrong of ['rev xs = xs', 'm + n = m', 'p ⇒ q']) {
  begin(wrong); const queue = [0]; let tried = 0;
  for (let round = 0; round < 12; round++) { const n = +val(s.say('length my_bench.offers')); if (!n) break; s.say(`make_move my_bench (nth my_bench.offers ${(round * 7 + 3) % n})`); tried++; assert.notEqual(open(), 0, wrong); assert.equal(val(s.say('is_none my_bench.done_by')), 'True'); }
}
begin('rev (xs'); assert.equal(open(), -1); assert.match(s.say('my_bench.outcome'), /expected \) but found the end/); begin('1 + T = 2'); assert.match(s.say('my_bench.outcome'), /types do not fit/);
assert.equal(s.say('!trouble'), '"" : String');
console.log(`proving: ${Object.keys(solutions).length} puzzles solved by ${moves} moves that were offered; what was proved was used; what is false stayed open`);
