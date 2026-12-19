// Letters: what somebody has changed and made in one world is written down, read into another, and is
// the same there, word for word. And definitions that need each other are put into the world together,
// or not at all.
import assert from 'node:assert/strict';
import { wake } from './look.mjs';

const quoted = (t) => '"' + t.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n') + '"';
const world = () => {
  const s = wake(1280, 800), raw = (e) => s.say(e), say = (e) => { const r = raw(e); assert.ok(!r.startsWith('!'), `${e.slice(0, 300)}: ${r}`); return r.replace(/ : [^:]*$/, ''); };
  // (long texts are cut short when they are shown, so they are asked for piece by piece)
  const text = (e) => { const size = +say(`str_len (${e})`); let out = ''; for (let i = 0; i < size; i += 300) out += JSON.parse(say(`str_sub (${e}) ${i} ${Math.min(300, size - i)}`)); return out; };
  const source = (n) => text(`match get_global "${n}" with | Some (g : Global) -> g.source | None -> "nothing"`), go = (n) => { for (let i = 0; i < n; i++) s.step(); };
  const settle = () => { for (let k = 1; k < 1e5; k++) { s.step(); if (k % 16 === 0 && say('(to_make_again.used, working (), away.away_doing)') === '(0, False, "")') return; } assert.fail('it does not come to an end'); };
  const fallen = () => JSON.parse(say('fallen_names ()')); s.step([[7, 0, 0, 0]]); s.still(); return { s, raw, say, text, source, go, settle, fallen };
};
const t0 = performance.now(), said = [], a = world();

// ---------------------------------------------------------------- put together

// two that need each other, a type, and one without a signature, in the wrong order
const pair = `-- is it even?
even_one : Int -> Bool
even_one n = n == 0 || odd_one (n - 1)

odd_one n = n != 0 && even_one (n - 1)

flower_of k = Petal k (k + 1)

type Blossom = Bud | Petal Int Int`;
assert.equal(a.say(`add_definitions ${quoted(pair)}`), '["even_one", "odd_one", "flower_of", "Blossom"]'); assert.equal(a.say('(even_one 10, odd_one 10, flower_of 2)'), '(True, False, Petal 2 3)'); assert.match(a.source('even_one'), /^-- is it even\?\neven_one : Int -> Bool\neven_one n/);
assert.equal(a.say('map (\\n -> is_none (tbl_get stones n)) ["even_one", "odd_one", "flower_of", "Blossom"]'), '[False, False, False, False]');
// if anything is wrong with one of them, nothing has happened: no definition, no type, no stone
const count = () => a.say('(length !things, length (filter (\\(g : Global) -> g.source != "") (vec_list (!the_world).ids)), tbl_has (!the_world).types "Twig", tbl_has (!the_world).cons "Twig_of", tbl_has (!the_world).globals "twig", is_none (tbl_get stones "twig"))'), was = count();
for (const [text, why] of [
  ['type Twig = Twig_of Int\n\ntwig = Twig_of "seven"', /^! this has type String but Int is needed here/],
  ['type Twig = Twig_of Int\n\ntwig x = leaf x', /^! I do not know the name leaf/],
  ['type Twig = Twig_of Int\n\ntwig = 1 / 0', /^! division by zero/],
  ['twig a b c d e f g h i j = a\n\ntype Twig = Twig_of Int', /^! a function can take at most nine arguments/],
  ['twig = 1\n\ntwig = 2', /^! twig is defined twice/], ['twig = 1\n\nfold = 2', /^! fold already exists/], ['twig : Int', /^! a signature needs a definition/], ['twig = 1\n\ntype Page = Twig_of Int', /^! there is already a type called Page/],
  // one that is there is replaced, but then the other cannot be
  ['odd_one n = "no"\n\ntwig = 5', /^! .*(String|Bool)/]]) { assert.match(a.raw(`add_definitions ${quoted(text)}`), why, text); assert.equal(count(), was, text); }
assert.equal(a.say('(even_one 7, odd_one 7)'), '(False, True)'); assert.equal(a.say('tbl_has (!the_world).types "Page"'), 'True', 'a type that was there is still there');
// two that use each other change their type at once, which neither could do alone
assert.match(a.raw('add_definitions "even_one : Int -> Int\\neven_one n = if n == 0 then 1 else odd_one (n - 1)"'), /^! /);
a.say(`add_definitions ${quoted('even_one : Int -> Int\neven_one n = if n == 0 then 1 else odd_one (n - 1)\n\nodd_one n = if n == 0 then 0 else even_one (n - 1)\n\nboth_of n = (even_one n, odd_one n)')}`); assert.equal(a.say('both_of 6'), '(1, 0)'); assert.equal(a.say('!trouble'), '""');
said.push('definitions that need each other are put in place together or not at all');

// ---------------------------------------------------------------- a letter

assert.equal(world().say('write_letter ()'), '""', 'in a new world there is nothing to tell');
const change = (w, n, t) => w.say(`redefine (match get_global "${n}" with | Some g -> g | None -> fail "no such thing") ${quoted(t)}`), euclid = a.source('euclid');
change(a, 'bone', 'bone = rgb 200 220 240'); change(a, 'euclid', euclid.replace('urem a b', 'urem b a'));
const mine = '# Mine\n=== not a heading\n\\=== nor this\n> both_of 5\n\n{{ patch "...../.>.o./....." }}\n… “and this” ·\n';
a.say(`place (page_thing "page 7" ${quoted(mine)} 1234 (0 - 5678) 900 True)`); a.say('match find (\\((p : Page), _) -> str_eq p.page_name "The law") !all_pages with | Some (p, t) -> (p.page_text <- p.page_text ^ "\\n- and more\\n\\n"; set_page p t) | None -> fail "no page"');
a.settle(); assert.deepEqual(a.fallen(), ['euclid_ends', 'euclid_by_light']);
a.say('add_definition ' + quoted('letter_now = write_letter ()')); const letter = a.text('letter_now').replace(/\n*letter_now = write_letter \(\)/, ''); assert.match(letter, /^A letter from one Henge to another\./); for (const x of ['=== changed\n', '=== added\n', '=== page The law\n', '=== new page 1234 -5678 900 page 7\n', '\n\\=== not a heading\n\\\\=== nor this\n']) assert.ok(letter.includes(x), x);

// another world reads it: in a copy first, and then itself
const b = world(), as_it_is = (w) => { w.say('add_definition "all_of_it = fold (\\\\h (n, t) -> h * 31 + str_hash t) 7 (source_as_it_is ())"'); return w.say('all_of_it'); }, page = (w, n) => w.text(`match find (\\((p : Page), _) -> str_eq p.page_name "${n}") !all_pages with | Some (p, _) -> p.page_text | None -> "no page"`);
b.say(`set_body letter_box ${quoted(letter)} 0`); assert.equal(b.text('letter_box.body_text'), letter);
b.say('try_letter letter_box.body_text'); b.settle(); const tried = b.say('!letter_remark'); assert.match(tried, /^\("In a copy of this world: Done: .*2 theorems would fall: euclid_ends, euclid_by_light\.", False\)$/); assert.equal(b.source('both_of'), 'nothing'); assert.equal(b.source('euclid'), euclid);
const done = JSON.parse(b.say('fst (read_letter letter_box.body_text)')); for (const n of ['bone', 'euclid', 'Blossom', 'even_one', 'odd_one', 'flower_of', 'both_of', 'the page The law', 'the new page page 7']) assert.ok(done.includes(n), n); assert.equal(done.length, 9);
b.settle(); assert.deepEqual(b.fallen(), ['euclid_ends', 'euclid_by_light']); assert.equal(b.say('(both_of 6, flower_of 1, code_plain == bone, bone == rgb 200 220 240)'), '((1, 0), Petal 1 2, True, True)');
assert.equal(page(b, 'page 7'), mine, 'a page comes through as it was'); assert.equal(page(b, 'The law'), page(a, 'The law')); assert.equal(b.say('match find_thing "page 7" with | Some t -> (t.tx >> 8, t.ty >> 8, t.tw >> 8) | None -> (0, 0, 0)'), '(1234, -5678, 900)');
// what the second world would write is the same letter; and to read it once more changes nothing
assert.equal(b.text('write_letter ()'), letter, 'the same letter'); assert.equal(b.say('read_letter letter_box.body_text').replace(/"the[^"]*"/g, '').replace(/[\[\], ()]/g, ''), ''); assert.equal(b.say('!trouble'), '""');
for (const n of ['euclid', 'bone', 'even_one', 'odd_one', 'both_of', 'flower_of']) assert.equal(b.source(n), a.source(n), n);
// one that cannot be read does nothing at all
const before = as_it_is(b); for (const [text, why] of [['hello', /^! This is no letter/], ['=== added\nrose = 1\n\nthorn = rose + "x"\n', /^! Nothing was done, because of thorn: /], ['=== page Nowhere\nhello\n', /^! There is no page here called Nowhere/], ['=== added\nrose = 1\n\n=== something else\n', /^! This heading makes no sense/]]) assert.match(b.raw(`read_letter ${quoted(text)}`), why); assert.equal(as_it_is(b), before); assert.equal(b.source('rose'), 'nothing');
// one that changes what the compiler needs is tried in a copy before: one that would spoil it is not read at all
{ const commutes = b.source('commutes'), remark = () => { const [, words, good] = b.say('!letter_remark').match(/^\((".*"), (\w+)\)$/); return [JSON.parse(words), good === 'True']; }, bad = `=== changed\n${commutes.replace('op == o_add', 'op == o_add || op == o_sub')}\n`, fine = `=== changed\n-- whether it matters which comes first\n${commutes}\n`;
  b.say(`do_letter ${quoted(bad)}`); assert.match(remark()[0], /^This letter changes what the compiler needs\. So a copy/); b.settle(); assert.match(remark()[0], /^In a copy of this world: /); assert.equal(remark()[1], false); assert.equal(b.source('commutes'), commutes);
  // (and one after which nobody would be told of changes any more)
  b.say(`do_letter ${quoted('=== changed\nask_code = 13\n')}`); b.settle(); assert.deepEqual(remark(), ['In a copy of this world: what is changed would not be seen any more', false]); assert.equal(b.source('ask_code'), 'ask_code = 3');
  b.say(`do_letter ${quoted(fine)}`); assert.match(remark()[0], /^This letter changes what the compiler needs/); assert.equal(b.source('commutes'), commutes); b.settle(); assert.deepEqual(remark(), ['In a copy of this world: Done: commutes.', true]); b.say(`do_letter ${quoted(fine)}`); assert.deepEqual(remark(), ['Done: commutes.', true]); assert.match(b.source('commutes'), /^-- whether it matters/);
  b.say(`do_letter ${quoted('=== changed\n' + commutes + '\n')}`); b.settle(); b.say(`do_letter ${quoted('=== changed\n' + commutes + '\n')}`); assert.equal(b.source('commutes'), commutes); assert.equal(b.say('!trouble'), '""'); }
said.push(`a letter of ${letter.length} characters makes a second world the same, and that writes the same letter`);

// ---------------------------------------------------------------- by the address, and by putting it in

const c = world(); c.s.still(false); c.say(`follow "letter:${quoted(letter).slice(1)}`); c.go(150); assert.equal(c.text('letter_box.body_text'), letter); assert.ok(c.s.asks.some(([what]) => what === 16), 'the address tells where one is');
// a text that is put in goes where one is writing, at once and as one step that can be taken back
c.say('(set_body letter_box "ab" 1; focus := Some letter_box)'); c.s.step([{ paste: 'one\n→ two' }]); c.s.step(); assert.equal(c.say('letter_box.body_text'), '"aone\\n→ twob"'); c.s.step([[5, 90, 122, 2]]); c.s.step(); assert.equal(c.say('letter_box.body_text'), '"ab"'); c.say('focus := None'); c.s.step([{ paste: 'nowhere' }]); c.s.step(); assert.equal(c.say('(letter_box.body_text, input.pasted)'), '("ab", "")'); assert.equal(c.say('!trouble'), '""');
console.log(`letters: ${said.join('; ')}; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
