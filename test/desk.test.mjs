// What the compiler has made of a definition, as it is told beside its text: that every definition can be
// read; that the words are right, for some; that the counts are those of the recorded moment; and that
// a click on a line leads to the very step at which that instruction was last carried out.
import assert from 'node:assert/strict';
import { wake } from './look.mjs';

const s = wake(1440, 900), raw = (e) => s.say(e), say = (e) => { const r = raw(e); assert.ok(!r.startsWith('!'), `${e.slice(0, 300)}: ${r}`); return r.replace(/ : [^:]*$/, ''); };
const click = (x, y) => { s.step([[1, x, y, 0]]); s.step([[2, x, y, 0]]); s.step([[3, x, y, 0]]); }, escape = () => { s.step([[5, 27, 0, 0]]); s.step(); };
s.step([[7, 0, 0, 0]]); s.still(false); for (let i = 0; i < 5; i++) s.step(); const t0 = performance.now(), said = [];
say('add_definition "lines_of name = match get_global name with\\n  | Some (g : Global) -> lines_of_code g\\n  | None -> fail \\"no such thing\\""');
const means = (n) => { const k = +say(`length (lines_of "${n}")`), out = []; for (let i = 0; i < k; i += 5) out.push(...JSON.parse(say(`map (\\(l : Code_line) -> if l.line_kind == 0 then l.line_means else l.line_is) (take 5 (drop ${i} (lines_of "${n}")))`))); return out; };

// ---------------------------------------------------------------- the words

assert.deepEqual(means('euclid'), ['euclid takes 2 things', 'unless b is 0, goes on at 2', 'goes back to whoever called, with a', 'r3 = a % b', 'r4 = b', 'a = b', 'b = r3', 'goes on with euclid a b']);
const index = means('str_index'); for (const w of ['calls str_len s', 'r1 = i < str_len s', 'if i < str_len s, goes on at 14', 'goes on with str_len s', 'calls str_at s i', 'r1 = str_at s i == c', 'unless str_at s i == c, goes on at 24', 'goes back to whoever called, with i', 'goes back to 5']) assert.ok(index.includes(w), `${w}\n${index.join('\n')}`);
const fold = means('fold'); for (const w of ['if xs is [], goes on at 9', 'x = head xs', 'r10 = arity f', 'calls f acc x', 'goes back to whoever called, with acc']) assert.ok(fold.includes(w), `${w}\n${fold.join('\n')}`);
const wire = means('paint_wire'); for (const w of ['r10 = s.first_corner', 'r2 = len s.first_corner', 'if i + 1 < len s.first_corner, goes on at 21', 'r1 = s.first_corner.[i + 1]']) assert.ok(wire.includes(w), `${w}\n${wire.join('\n')}`);
const maybe = means('tbl_get'); assert.ok(maybe.includes('goes back to whoever called, with None'), maybe.join('\n')); assert.ok(means('paint_about').some((w) => /rested_on/.test(w)));
// a text in the code, and the value of a reference that is stale once it was written
assert.ok(means('paint_title').includes('"HENGE"')); say('add_definition "held_back (r : Ref Int) =\\n  let before = !r\\n  r := before + 1\\n  before * !r"'); const held = means('held_back'); assert.ok(held.some((w) => /^!r = before \+ 1$/.test(w)), held.join('\n')); assert.ok(!held.some((w) => /^!r = !r/.test(w)));
// every definition there is
const count = +say('(!the_world).ids.count'); let n = 0, lines = 0, empty = 0;
for (let i = 1; i < count; i += 20) { const [a, b, c] = say(`fold (\\(n, l, e) (g : Global) -> if g.code_size == 0 then (n, l, e) else (n + 1, l + length (lines_of_code g), e + length (filter (\\(c : Code_line) -> c.line_kind == 0 && c.line_means == "") (lines_of_code g)))) (0, 0, 0) (take 20 (drop ${i} (vec_list (!the_world).ids)))`).match(/\d+/g).map(Number); n += a; lines += b; empty += c; }
assert.ok(n > 3000); assert.equal(empty, 0, 'instructions without a meaning'); said.push(`${n.toLocaleString('en')} definitions read, ${lines.toLocaleString('en')} lines, each with its meaning`);

// ---------------------------------------------------------------- the counts, and the way to why

say('go_to_thing "The law"'); for (let i = 0; i < 90; i++) s.step(); let asked = 0, often = 0;
for (const name of ['paint_piece', 'frame', 'text_part', 'typed', 'paint_patch', 'mulq', 'euclid']) {
  say(`follow "code:${name}"`); for (let i = 0; i < 4; i++) s.step(); assert.equal(say('!trouble'), '""');
  const [entry, size] = say(`match get_global "${name}" with | Some (g : Global) -> (g.entry, g.code_size) | None -> (0, 0)`).match(/\d+/g).map(Number), p = s.past, k = +say('match !the_desk with | Some (d : Code_desk) -> d.desk_moment | None -> 0 - 1'); assert.ok(k > 0, name);
  // counted here in another way: one instruction after another, in a machine that lives that moment again; and when each was last carried out
  p.seek(k); const m = p.p, mine = new Array(size).fill(0), lastly = new Array(size).fill(-1); p.reading = p.from[k]; p.retell(m); for (let j = 0; ; j++) { const at = m.pc - entry + 4; if (at >= 0 && at < size) { mine[at]++; lastly[at] = j; } m.run(1, true); if (m.halted) { const what = m.M[64]; if (what === 1 || what === 2) break; if (what === 3) m.invalidate(m.M[65], m.M[66]); p.retell(m); } } p.j = -1; p.frame = -1; p.n = 0; p.second().flush(); p.pVersion = -1;
  const told = []; for (let i = 0; i < size; i += 60) told.push(...JSON.parse(say(`match !the_desk with | Some (d : Code_desk) -> map (\\i -> d.desk_counts.[i]) (range ${i} ${Math.min(size, i + 60) - 1}) | None -> []`))); assert.deepEqual(told, mine, `the counts of ${name}`);
  // a line that was carried out, the last of those that can be seen: the click leads to the last step at which it was
  const rows = JSON.parse(say(`match !the_desk with | Some (d : Code_desk) -> take 40 (map (\\(l : Code_line) -> if l.line_kind == 0 then l.line_at else 0) (array_list d.desk_lines)) | None -> []`)), row = rows.findLastIndex((a) => a > 0 && mine[a - entry + 4] > 0);
  if (row >= 0) { const here = rows[row] - entry + 4; if (mine[here] > 1) often++; click(1000, 92 + row * 19 + 9); assert.equal(say('!trouble'), '""'); assert.equal(say('match inquiry.scenes with | (q : Scene) :: _ -> (q.seen_at, (deed q.seen_at).deed_pc) | [] -> (0, 0)'), `(${lastly[here]}, ${rows[row]})`, `${name}, line ${row}`); asked++; escape(); assert.equal(say('match !the_desk with | Some (d : Code_desk) -> d.desk_of.gname | None -> "none"'), `"${name}"`, 'the way back'); }
  else { const any = rows.findIndex((a) => a > 0); click(1000, 92 + any * 19 + 9); assert.match(say('match !the_desk with | Some (d : Code_desk) -> d.desk_remark | None -> ""'), /not carried out/); }
  escape(); assert.equal(say('is_none !curtain'), 'True');
}
assert.ok(asked >= 5); assert.ok(often >= 3, 'some have to be carried out more than once'); said.push(`the counts of seven agree with a second counting, and ${asked} lines lead to where they were last carried out`);

// ---------------------------------------------------------------- from a stone, and whether it is right

say('fly_to_stone "euclid"'); for (let i = 0; i < 150; i++) s.step(); say('follow "code:euclid"'); for (let i = 0; i < 4; i++) s.step(); assert.equal(say('!trouble'), '""'); escape();
console.log(`desk: ${said.join('; ')}; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
