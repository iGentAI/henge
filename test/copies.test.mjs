// Copies of the world: what a copy does has not happened here; what it finds comes in by the Door, so
// that the past stays exact; a change can be tried there; and another surveyor's ground is laid.
import assert from 'node:assert/strict';
import { wake } from './look.mjs';

const s = wake(1280, 800), raw = (e) => s.say(e), say = (e) => { const r = raw(e); assert.ok(!r.startsWith('!'), `${e.slice(0, 300)}: ${r}`); return r.replace(/ : [^:]*$/, ''); };
const go = (n) => { for (let i = 0; i < n; i++) s.step(); }, quoted = (t) => '"' + t.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n') + '"', define = (t) => say(`add_definition ${quoted(t)}`);
const until = (e, want, most = 4000) => { for (let i = 0; i < most; i++) { s.step(); if (i % 4 === 0 && say(e) === want) return; } assert.fail(`${e} is ${say(e)} and never becomes ${want}`); };
const source = (n) => JSON.parse(say(`match get_global "${n}" with | Some (g : Global) -> g.source | None -> fail "no such thing"`));
s.step([[7, 0, 0, 0]]); s.still(); const t0 = performance.now(), said = [];

// ---------------------------------------------------------------- one thing done elsewhere

define('brought = ref ""'); define('take_it found = brought := (match found with\n  | Got a -> "got " ^ str_pack a 0 (len a)\n  | Got_not w -> "not " ^ w)');
const send = (work) => say(`in_a_copy "tries something" { mission = \\() -> ${work}, needs_only = "" } take_it`), back = () => { until('away.away_doing', '""'); return JSON.parse(say('!brought')); };
assert.equal(send('letters_of (str_int (sum (range 1 1000)))'), 'True'); assert.equal(send('words 1'), 'False', 'one at a time'); assert.equal(back(), 'got 500500');
send('fail "no such luck"'); assert.equal(back(), 'not no such luck');
send('(nth [1] 5; words 1)'); assert.match(back(), /^not nth/);
// whatever a copy does to itself has not happened here (it asks afresh there, since the code of this question has the old one in it)
define('twice x = x + x'); const here = say('(changes_made, length !things, peek code_top_cell)');
send('(ignore (add_definition "twice x = 3 * x"); things := []; brought := "nothing"; (match ask_for "twice 7" with | Reply t v -> letters_of (show_value t v) | Refused m -> fail m))'); assert.equal(back(), 'got 21'); assert.equal(say('twice 7'), '14'); assert.match(source('twice'), /x \+ x/);
assert.equal(say('(changes_made, length !things)'), here.replace(/, \d+\)$/, ')')); assert.equal(say('!is_copy'), 'False');
// a copy cannot send for another, and tells how far it has come
send('(tell_so_far 7; letters_of (if in_a_copy "nothing" { mission = \\() -> words 0, needs_only = "" } (\\f -> ()) then "yes" else "no"))'); assert.equal(back(), 'got no'); assert.equal(say('away.so_far'), '7');
// nobody has to wait for it
define('for_ever n = if n == 0 - 1 then n else for_ever (n .&. 255)'); send('words (for_ever 3)'); go(30); assert.equal(say('away.away_doing'), '"tries something"'); say('let_copy_go ()'); assert.equal(JSON.parse(say('!brought')), 'not nobody waited for it'); assert.equal(send('letters_of "again"'), 'True'); assert.equal(back(), 'got again');
// and one that has forgotten how to tell anything is lost, and no more than that
send('(ignore (redefine (match get_global "ask" with | Some g -> g | None -> fail "none") "ask : Int -> Int -> Int -> Int -> Unit\\nask what a b c = halt ()"); words 1)'); assert.equal(back(), 'not the copy was lost'); assert.equal(send('letters_of "well"'), 'True'); assert.equal(back(), 'got well');
assert.equal(say('!trouble'), '""');

define('test_by name = match find (\\(c : Check) -> str_eq c.tested_by name) checks with\n  | Some (c : Check) ->\n    do_check c\n    (c.stage_of, c.says)\n  | None -> (0, "no such test")');

// ---------------------------------------------------------------- a change tried there

const tried = (name, text) => { say(`match tbl_get stones "${name}" with | Some s -> try_in_a_copy s ${quoted(text)} | None -> fail "no stone"`); until('away.away_doing', '""'); const [ok, words] = say(`match tbl_get stones "${name}" with | Some s -> (s.message_good, s.message) | None -> fail "none"`).match(/^\((\w+), (".*")\)$/).slice(1); return [ok === 'True', JSON.parse(words)]; };
const euclid = source('euclid'), r1 = tried('euclid', euclid.replace('urem a b', 'urem b a')); assert.deepEqual(r1, [false, 'In a copy of this world it went into its place. 2 theorems would fall: euclid_ends, euclid_by_light.']);
assert.equal(source('euclid'), euclid); assert.equal(say('euclid 1071 462'), '21'); assert.equal(say('length (filter (\\l -> not (still_stands l)) !lintels)'), '0');
assert.deepEqual(tried('bone', 'bone = rgb 1 2 (3 / 0)'), [false, 'In a copy of this world it could not be done: division by zero']);
{ const [ok, words] = tried('bone', 'bone = rgb 1 2 3'); assert.ok(ok); assert.match(words, /^In a copy of this world it went into its place.*No theorem speaks of it\.$/); } assert.equal(say('bone == rgb 226 221 208'), 'True');
said.push('changes are tried without being made');

// ---------------------------------------------------------------- the compiler itself

// What the compiler needs is only changed here if it could be changed in a copy and the compiler could still make
// itself there: for if it were spoilt, nobody could ever set it right.
define('at_the_stone name text = match tbl_get stones name with\n  | Some (s : Stone) ->\n    let e = new_editor text False\n    s.editor <- Some e\n    change_stone s e\n    s.message\n  | None -> fail "no stone"');
define('stone_says name = match tbl_get stones name with\n  | Some (s : Stone) -> (s.message_good, s.message, match s.editor with\n    | Some (e : Editor) -> e.wrong_at\n    | None -> 0 - 1)\n  | None -> fail "no stone"');
const compiler_changed = (name, text) => { assert.match(say(`at_the_stone "${name}" ${quoted(text)}`), /^"The compiler needs this too\. So a copy of this world tries first/); until('away.away_doing', '""'); const [, good, words, at] = say(`stone_says "${name}"`).match(/^\((\w+), (".*"), (-?\d+)\)$/); return [good === 'True', JSON.parse(words), +at]; };
const commutes = source('commutes'), wrong = commutes.replace('op == o_mul', 'op == "mul"');
assert.deepEqual(compiler_changed('commutes', wrong), [false, 'this has type String but Int is needed here', wrong.indexOf('"mul"')]); assert.equal(source('commutes'), commutes);
{ const [good, words] = compiler_changed('commutes', commutes.replace('op == o_add', 'op == o_add || op == o_sub')); assert.ok(!good); assert.match(words, /^This was not put in place, for the compiler needs it\. In a copy of this world it could not make itself any more: /); assert.equal(source('commutes'), commutes); assert.equal(say('7 - 2 * 3 - 1'), '0'); }
{ const [good, words] = compiler_changed('commutes', commutes.replace('op == o_add || ', '')); assert.ok(good, words); assert.match(words, /^in place\. The compiler makes other code now/); assert.match(say('test_by "check_compiler"'), /^\(4, /, 'what is here was made by another compiler'); }
{ const [good, words] = compiler_changed('commutes', commutes); assert.ok(good, words); const r = say('test_by "check_compiler"'); assert.match(r, /^\(3, .*all of it the same, word for word/, r); }
{ const ask_code = source('ask_code'), [good, words] = compiler_changed('ask_code', 'ask_code = 13'); assert.ok(!good, 'nobody would be told of changes any more'); assert.match(words, /would not be seen any more$/); assert.equal(source('ask_code'), ask_code); }
said.push('what the compiler needs is only changed if it can still make itself');

// ---------------------------------------------------------------- another surveyor

define('circle_now () = match !the_henge with\n  | Some (s : Show) -> s\n  | None -> fail "no henge"'); define('drawn () = fold (\\h v -> h * 31 + v) 7 (array_list (circle_now ()).corners)');
define('work_out text =\n  let h = circle_now ()\n  set_task h text\n  while h.told == "" do shine h 100000\n  (h.told, h.sky_of.day)'); define('undo_it () =\n  let h = circle_now ()\n  turn_round h\n  while h.backwards do move_on h 100000\n  (h.sky_of.day, h.sky_of.strikes_cell.[0])');
const places = source('register_places'), home = say('drawn ()'), change = (text) => say(`redefine (match get_global "register_places" with | Some g -> g | None -> fail "none") ${quoted(text)}`), settled = () => until('(away.away_doing, !ground_wanted, to_make_again.used, working ())', '("", False, 0, False)', 40000);
assert.ok(places.includes('500')); change(places.replace('500', '430')); go(3); assert.equal(say('away.away_doing'), '"surveys the ground for the new plan"'); assert.equal(say('drawn ()'), home, 'until then the old circle stands');
settled(); assert.equal(say('!trouble'), '""'); const other = say('drawn ()'); assert.notEqual(other, home, 'the circle has another form'); assert.equal(say('work_out "gcd 1071 462"'), '("21 : Int", 185)'); assert.equal(say('undo_it ()'), '(0, 0)');
assert.match(say('test_by "check_roads"'), /^\(3, "15,315 roads/); said.push('a henge of another form is surveyed in a copy, and computes');
// the old ground was kept, so nobody has to go for it
change(places); go(3); assert.equal(say('(away.away_doing, !ground_wanted)'), '("", False)'); assert.equal(say('drawn ()'), home); assert.equal(say('work_out "gcd 1071 462"'), '("21 : Int", 185)');

// ---------------------------------------------------------------- and the past

// All of this lived again from the first moment, in a machine that never sends a copy anywhere, is the
// same word for word: what copies have found was told to the world, and that is remembered.
const p = s.past, last = p.count - 1, now_is = s.m.M.slice(0, 0xD80000), began = p.marks[0].at; assert.equal(p.marks[0].k, 0); p.restore(p.marks[0]); while (p.j < last) p.live();
let differ = 0; for (let i = 0; i < now_is.length; i++) if (p.p.M[i] !== now_is[i]) differ++; assert.equal(differ, 0, `${differ} words differ when all is lived again`); assert.equal(p.p.icount, s.m.icount);
said.push(`${last} frames and ${((s.m.icount - began) / 1e9).toFixed(1)} thousand million instructions lived again without any copy, every word the same`); assert.equal(say('!trouble'), '""');
console.log(`copies: ${said.join('; ')}; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
