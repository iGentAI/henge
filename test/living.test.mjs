// Evaluation and redefinition, in the finished world, with the definitions of living.sn added to it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wake } from './look.mjs';
const s = wake(), quoted = (t) => '"' + t.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n') + '"';
let todo = readFileSync(new URL('./living.sn', import.meta.url), 'utf8').split(/\n+(?=[a-z])/).map((d) => d.replace(/(^|\n)--[^\n]*/g, '').trim()).filter((d) => d);
while (todo.length) {                                     // each after those it needs
  const left = []; let said = '';
  for (const d of todo) { said = s.say(`(define_new "test" ${quoted(d)}).gname`); if (said !== `${quoted(d.split(' ')[0])} : String`) left.push(d); }
  assert.ok(left.length < todo.length, said); todo = left;
}
assert.equal(s.say('living_test ()'), '() : Unit');
let got = ''; for (let i = 0, n = parseInt(s.say('str_len !living_said')); i < n; i += 400) got += JSON.parse(s.say(`str_sub !living_said ${i} ${Math.min(400, n - i)}`).replace(/ : String$/, ''));
if (process.argv[2]) console.log(got);
const has = (s) => assert.ok(got.includes(s), `missing: ${s}\n${got}`);
has('1 + 2 * 3 = 7 : Int'); has('[1, 4, 9, 16, 25] : List Int'); has('[Some "a\\nb", None] : List (Maybe String)'); has('(1, True, "x") : (Int, Bool, String)');
has('a + b = 30 : Int'); has('refused: this has type String but Int is needed here'); has('I do not know the name foo'); has('refused: oops'); has('refused: nth');
has('describe 7 = "area 21"'); has('describe 7 = "area 2100"'); has('kept: this has type Int but String is needed here'); has('report_kind 9 = "big"'); has('report_kind 9 = "exactly 14"'); has('triple (area_of 1 1) = 300'); has('already exists');
has('diamond_top 4 = "5/5"'); has('\na -> List a\n'); has('it + 1 = 100'); has('it + 2 = 101');
assert.equal(got.split('report_kind 9 = "exactly 14"').length, 3, 'a refused change must leave the old behaviour');
// a new definition may have its signature above it, if that is for the same name
assert.equal(s.say('(define_new "test" "twice_it : Int -> Int\\ntwice_it x = x + x").gname'), '"twice_it" : String'); assert.equal(s.say('(twice_it 21, twice_it)'), '(42, ⟨twice_it⟩) : (Int, Int -> Int)');
assert.match(s.say('(define_new "test" "other : Int -> Int\\nthrice_it x = x * 3").gname'), /^! this signature is for other, not thrice_it/);
// several at once may need each other, and if one of them makes no sense none is there
assert.equal(s.say('(define_new "test" "one_b = one_a + 1\\n\\none_a = 1").gname'), '"one_a" : String'); assert.equal(s.say('(one_a, one_b)'), '(1, 2) : (Int, Int)'); assert.match(s.say('(define_new "test" "one_c = 1\\n\\none_d = one_c ^ \\"x\\"").gname'), /^! this has type Int but String is needed here/); assert.match(s.say('one_c'), /^! I do not know the name one_c/);
console.log('living: evaluation and redefinition behave');
