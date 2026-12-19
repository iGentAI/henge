// A world raises another from its own source, without the builder and without the translator that the
// builder uses. If nothing was changed, that is the world of the finished file: the first image is the one
// that the translator makes, and what comes of it is the same, every word and every register. If something
// was changed, the new world has it in its source, was compiled with it, and knows nothing of the old one.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstImage, Stand } from '../build/build.mjs';
import { Young } from '../host/copy.js';
import { unpackPages } from '../host/image.js';
import { wake } from './look.mjs';

const t0 = performance.now(), quoted = (t) => '"' + t.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n') + '"', said = [];
const sayer = (s) => (e) => { const r = s.say(e); assert.ok(!r.startsWith('!'), `${e.slice(0, 300)}: ${r}`); return r.replace(/ : [^:]*$/, ''); };
// what a copy is told to raise is caught here on the way
let image = null; const begin = Young.prototype.answer; Young.prototype.answer = function () { if (this.pictures === 0) image = this.m.M.slice(0, 0x100000); begin.call(this); };
const raise = (s, say) => { say('raise_anew ()'); assert.equal(say('away.away_doing'), '"raises a new one"', say('!raising_remark')); for (let i = 0; say('away.away_doing') !== '""'; i++) { assert.ok(i < 4000, 'it does not come to an end'); for (let k = 0; k < 8; k++) s.step(); } return say('!raising_remark'); };

// ---------------------------------------------------------------- the same again
if (process.argv[2] !== 'changed') {
  const s = wake(1280, 800), say = sayer(s); s.step([[7, 0, 0, 0]]); s.still(); say('go_to_thing "Keep it, or send it"'); for (let i = 0; i < 4; i++) s.step();
  const words = raise(s, say); assert.match(words, /^\("The new world stands, after [0-9,]+ million instructions\.", True\)$/); assert.equal(say('!is_raised'), 'True');
  const mem = firstImage(() => {}).mem.slice(0, 0x100000); for (const [a, v] of [[70, 1280], [71, 800], [72, 256], [74, 1797000000]]) mem[a] = v;
  let n = 0; for (let a = 0; a < mem.length; a++) if (mem[a] !== image[a] && !(a >= 70 && a <= 80)) n++; assert.equal(n, 0, `${n} words of the first image are not those that the translator makes`);
  const y = s.raised, m = y.m, st = JSON.parse(readFileSync(new URL('../dist/world.json', import.meta.url), 'utf8')), want = new Int32Array(1 << 24); unpackPages(new Uint8Array(readFileSync(new URL('../dist/world.bin', import.meta.url))), want);
  let differ = 0; for (let a = 0; a < 0xD80000; a++) if (m.M[a] !== want[a]) differ++; assert.equal(differ, 0, `${differ} words are not as in the world of the builder`); assert.deepEqual([...m.R.subarray(0, 16)], st.registers); assert.deepEqual([m.pc, m.icount], [st.pc, st.icount]);
  say('ask ask_save 1 0 0'); assert.deepEqual(s.asks.at(-1).slice(0, 2), [10, 1], 'and it can be kept');
  said.push(`unchanged, the same world to the last of ${(0xD80000).toLocaleString('en')} words, after ${(st.icount / 1e9).toFixed(1)} thousand million instructions`);
}

// ---------------------------------------------------------------- another one
{
  const s = wake(1280, 800), say = sayer(s); s.step([[7, 0, 0, 0]]); s.still();
  // a colour; something added, with a type; a page; the compiler itself (it puts smaller numbers only into an instruction); and a theorem that does not hold
  const change = (n, t) => say(`redefine (match get_global "${n}" with | Some g -> g | None -> fail "no such thing") ${quoted(t)}`), source = (n) => { const g = `(match get_global "${n}" with | Some (g : Global) -> g.source | None -> fail "no such thing")`, size = +say(`str_len ${g}`); let out = ''; for (let i = 0; i < size; i += 500) out += JSON.parse(say(`str_sub ${g} ${i} ${Math.min(500, size - i)}`)); return out; };
  change('moss', 'moss = rgb 200 90 160'); say(`add_definitions ${quoted('type Season = Spring | Summer Int\n\nseasons = [Spring, Summer 3]\n\nhow_warm s = match s with\n  | Spring -> 12\n  | Summer n -> 20 + n')}`);
  say(`place (page_thing "mine" ${quoted('# Mine\n> map how_warm seasons\n')} 100 200 900 True)`); const was_small = source('small'); change('small', was_small.replace(/^small (\w+) = .*$/m, 'small $1 = $1 >= 0 - 255 && $1 < 256')); change('filter_every', source('filter_every').replace('"every p (filter p xs)"', '"every p (filter q xs)"'));
  for (let k = 0; k < 1e5 && say('(to_make_again.used, working (), away.away_doing)') !== '(0, False, "")'; k++) for (let i = 0; i < 8; i++) s.step(); assert.equal(say('fallen_names ()'), '["filter_every"]');
  const words = raise(s, say); assert.match(words, /What has fallen here lies there as well: filter_every\./);
  const b = new Stand(s.raised.m), there = sayer(b); b.time = 1000; b.recall = () => b.write(65, [0]); b.still(); assert.equal(there('!trouble'), '""');
  assert.equal(there('(moss == rgb 200 90 160, map how_warm seasons, gcd 1071 462)'), '(True, [12, 23], 21)'); assert.equal(there('fallen_names ()'), '["filter_every"]'); assert.equal(there('match lintel_named "filter_every" with | Some l -> l.lintel_fell != "" | None -> False'), 'True');
  assert.equal(there('(match get_global "how_warm" with | Some (g : Global) -> g.home | None -> "", match find_thing "mine" with | Some t -> (t.tx >> 8, t.ty >> 8) | None -> (0, 0))'), '("added", (100, 200))'); assert.equal(there('match find_thing "source:added" with | Some t -> True | None -> False'), 'True', 'what was added has its place among the sources');
  // the compiler that this world has made is the changed one: no number above 255 is put into an instruction; and it is the fixed point of its own source
  assert.match(there('small'), /small/); assert.equal(there('(small 300, small 200)'), '(False, True)'); there(`add_definition ${quoted('tested = match find (\\(c : Check) -> str_eq c.tested_by "check_compiler") checks with\n  | Some (c : Check) -> c\n  | None -> fail "none"')}`); there('do_check tested'); assert.equal(there('tested.stage_of'), '3', there('tested.says'));
  said.push('changed in a colour, a theorem and the compiler, another one, with what was added and the pages');
}
console.log(`raising: ${said.join('; ')}; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
