// Why: from a pixel, through the source, across frames, to a key that was struck; and from
// a pixel to an instruction that light carries out with the same result.
import assert from 'node:assert/strict';
import { wake } from './look.mjs';

const show = process.argv[2] === 'show';
const s = wake(); s.step([[7, 0, 0, 0]]); s.still();
const scene = (e) => s.say(`match inquiry.scenes with | (s : Scene) :: _ -> (${e}) | [] -> fail "no scene"`);
const text = (r) => r.replace(/ : \w+$/, '').replace(/^"|"$/g, '').replace(/\\(.)/g, '$1');
const story = () => text(scene('join " " (map fst s.story)'));
const where = () => text(scene('match s.whose with | Some (g : Global) -> g.gname | None -> "-"'));
const settle = () => { for (let i = 0; i < 4; i++) s.step(); };
const follow = {
  variable: (n) => scene(`match find (\\(v : Var) -> str_eq v.var_name "${n}") s.at_hand with | Some v -> ask_var s v | None -> fail "no ${n}"`),
  caller: (n) => scene(`match find (\\(_, name, _) -> str_eq name "${n}") (caller_lines s.callers) with | Some (i, _, _) -> ask_caller s i | None -> fail "no caller ${n}"`),
  'who put it there': () => scene('ask_word s.read_from s.seen_at'),
  'where from': () => scene('ask_origin (maker s.put_away s.seen_at) s.seen_at "this"'),
};
const walk = (steps) => {
  for (const [how, what, place, said] of steps) {
    const r = follow[how](what); assert.ok(!r.startsWith('!'), `${how} ${what}: ${r}`);
    settle();
    if (show) console.log(`${(how + ' ' + (what || '')).padEnd(22)} ${where().padEnd(14)} ${story()}`);
    if (place) assert.equal(where(), place, `${how} ${what}`);
    if (said) assert.match(story(), said);
  }
};

// The test brings its own page, far from everything, seen so that a unit is a pixel. Type a
// 7 at the end of its question, let some time pass, and point at the new letter.
const words = 'map (\\x -> x * x) (range 1 10)', top = 90000;
s.say(`place (sheet "try" "> ${words.replace(/\\/g, '\\\\')}" 0 ${top} 900)`);
s.say(`set_view (u 640) (u ${top + 400}) 65536`); s.step();
const line = 44 + 3 + 16, from = 44 + 16 + +s.say(`text_width "${words.replace(/\\/g, '\\\\')}" (u 15) >> 8`).split(' ')[0];
s.step([[1, 700, line, 0], [2, 700, line, 0]]); s.step([[3, 700, line, 0]]); s.step();
s.step([[5, 0, 55, 0]]);
for (let i = 0; i < 40; i++) s.step();
let best = -1, x = 0, y = 0;                              // the point of the letter that is most its colour
for (let b = line - 12; b < line + 8; b++) for (let a = from; a < from + 7; a++) { const v = s.m.M[0xE00000 + b * s.w + a], g = ((v >> 8) & 255) - Math.abs((v & 255) - 150); if (g > best && (v & 255) < 200) { best = g; x = a; y = b; } }
s.step([[2, x, y, 2], [3, x, y, 2]]); settle();
if (show) console.log(' '.repeat(22), where().padEnd(14), story());
assert.match(story(), /^This point became red \d+ green \d+ blue \d+, painted by poke p/);
walk([
  ['caller', 'text_part', 'text_part', /draw_glyph g .* was called for/],
  ['variable', 's', 'paint_piece', /Here s gave "7"/],
  ['who put it there', '', 'code_pieces', /Here Words .* was made, and "7" is a part of it/],
  ['variable', 's', 'run_editor', /e\.body_text gave/],
  ['who put it there', '', 'set_body', /was put into memory word .* by e\.body_text <- s/],
  ['variable', 's', 'insert_text', /str_concat .* gave "map .*7"/],
  ['variable', 't', 'use_key', /chr ch gave "7"/],
  ['variable', 'ch', 'use_key', /ch gave 55/],
  ['who put it there', '', 'read_events', /Key a b c was made, and 55 is a part of it/],
  ['where from', '', 'read_events', /b gave 55/],
  ['who put it there', '', 'read_events', /was made, and 55 is a part of it/],
  ['where from', '', 'read_events', /gave 55/],
  ['who put it there', '', '-', /This came from outside\. You struck the key ‘7’\./],
]);

// all that has been told, a line for each scene
const told = () => { const r = s.say('join "\\n" (map (\\(c : Scene) -> join " " (map fst c.story)) (rev inquiry.scenes))'); assert.ok(r.endsWith(' : String'), r); return JSON.parse(r.replace(/ : String$/, '')).split('\n').map((l) => l.replace(/ +/g, ' ')); };

// the world can do all of this asking by itself, if one presses the button
const tell = (px, py) => {
  s.step([[1, px, py, 0]]); s.step([[2, px, py, 2], [3, px, py, 2]]); settle();
  const bx = px > s.w / 2 ? 500 : 1200; s.step([[1, bx, 777, 0]]); s.step([[2, bx, 777, 0]]); s.step([[3, bx, 777, 0]]);
  for (let i = 0; i < 400 && s.say('inquiry.telling || not (is_none inquiry.slow)').startsWith('True'); i++) s.step();
  const all = told();
  if (show) console.log(all.map((l, i) => `   ${i + 1}. ${l}`).join('\n'));
  s.say('leave_inquiry ()'); settle(); return all;
};
s.say('leave_inquiry ()'); settle();
const whole = tell(x, y);
assert.match(whole[0], /^This point became/); assert.match(whole[whole.length - 1], /You struck the key ‘7’/); assert.ok(whole.length > 5 && whole.length < 20, `${whole.length} scenes`);
s.say('go_to_thing \"Ask why\"'); for (let i = 0; i < 80; i++) s.step();
let t = null; for (let b = 100; b < 160 && !t; b++) for (let a = 100; a < 320 && !t; a++) { const v = s.m.M[0xE00000 + b * s.w + a]; if ((v & 255) > 235 && ((v >> 8) & 255) > 190 && ((v >> 16) & 255) < 115) t = [a, b]; }
const title = tell(...t);
assert.match(title[title.length - 1], /They stand in the book, pages.txt: Ask why/);

// the button beside an answer: from its first letter through the multiplication to the words of the
// question, as they stand in the book; and when the question was changed, to the key that was struck
const press = (px, py) => { s.step([[1, px, py, 0]]); s.step([[2, px, py, 0]]); s.step([[3, px, py, 0]]); };
let why = null; for (let b = 110; b < 400 && !why; b++) for (let a = 900; a < 1250 && !why; a++) { const v = s.m.M[0xE00000 + b * s.w + a]; if ((v & 255) === 48 && ((v >> 8) & 255) === 55 && ((v >> 16) & 255) === 66) why = [a + 8, b + 6]; }
const about = () => {
  press(...why); for (let i = 0; i < 500 && (i < 8 || s.say('inquiry.stage == 3 && not inquiry.telling && is_none inquiry.slow').startsWith('False')); i++) s.step();
  const all = told();
  if (show) console.log(all.map((l, i) => `   ${i + 1}. ${l}`).join('\n'));
  s.say('leave_inquiry ()'); settle(); return all;
};
const before = about(), has = (all, r) => assert.ok(all.some((l) => r.test(l)), `${r} is not in\n${all.join('\n')}`);
assert.match(before[1], /^It is a part of the letter ‘4’ in "42 : Int"/); has(before, /^Here 6 \* 7 gave 42\./); has(before, /code of what was asked, 6 \* 7\./); assert.match(before[before.length - 1], /They stand in the book, pages.txt: 6 \* 7$/);
press(400, why[1] - 24); s.step([[5, 35, 0, 0]]); s.step([[5, 0, 56, 0]]); s.step([[5, 13, 0, 2]]); for (let i = 0; i < 10; i++) s.step();
const after = about();
assert.match(after[1], /^It is a part of the letter ‘4’ in "468 : Int"/); has(after, /^Here 6 \* 78 gave 468\./); has(after, /^The letter came into "8" by chr ch/); assert.match(after[after.length - 1], /You struck the key ‘8’/); assert.ok(after.length > 8 && after.length < 20, `${after.length} scenes`);

// the same kind of question about a colour ends in a definition
s.say('set_view 0 0 (65536 / 9)'); s.step();
s.step([[2, 560, 250, 2], [3, 560, 250, 2]]); settle();
walk([['variable', 'c', 'paint_henge', /turf gave red 17 green 23 blue 24/], ['who put it there', '', 'turf', /turf is a name for a value/]]);

// and light does what the machine did
let lit = 0;
for (const [x, y] of [[560, 250], [521, 205], [300, 400]]) {
  s.say('leave_inquiry ()'); settle(); s.say('set_view 0 0 (65536 / 9)'); s.step();
  s.step([[2, x, y, 2], [3, x, y, 2]]); settle();
  for (const back of [0, 3, 11, 12, 40, 41, 42, 77]) {
    const r = text(scene(`(match !the_henge with
      | Some (t : Show) ->
        relive t (s.seen_at - ${back})
        while t.on_wire >= 0 do shine t 10000000
        str_concat [t.asked, ": ", t.told]
      | None -> "")`));
    assert.match(r, /as it did then ✓|light goes on at/, r); lit++;
    if (show) console.log('by light:', r);
  }
}
console.log(`why: a pixel was followed through 13 causes to the key that was struck; ${lit} recorded instructions redone by light`);
