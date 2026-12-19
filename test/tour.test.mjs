// Everything on the plain is looked at once, from near enough to fill a large window, one thing
// after another in the same world: nothing may get into trouble, be it only for want of room.
import assert from 'node:assert/strict';
import { wake } from './look.mjs';
const s = wake(1920, 1080); s.step([[7, 0, 0, 0]]);
const names = []; for (let i = 0, n = parseInt(s.say('length !things')); i < n; i += 20) names.push(...JSON.parse(s.say(`map (\\(t : Thing) -> t.label) (take 20 (drop ${i} !things))`).replace(/ : List String$/, '')));
let most = 0, where = ''; const t0 = performance.now();
for (const n of names) {
  const q = JSON.stringify(n); s.say(`match find_thing ${q} with | Some (t : Thing) -> set_view (t.tx + t.tw / 2) (t.ty + t.th / 2) (min (ratio (1920 << 8) t.tw) (ratio (1080 << 8) (max 256 t.th))) | None -> ()`);
  const i0 = s.m.icount; for (let k = 0; k < 4; k++) s.step(); const cost = (s.m.icount - i0) / 4e6; if (cost > most) { most = cost; where = n; }
  assert.equal(s.say('!trouble'), '"" : String', n);
}
// On no page of the walk does anything say in red that it could not be made. (On the one about the
// language a question is wrong on purpose.)
const stops = parseInt(s.say('length !the_walk')), RUST = 222 | 130 << 8 | 96 << 16, red = () => { let n = 0; const M = s.m.M; for (let i = 0xE00000, e = i + 1920 * 1080; i < e; i++) if ((M[i] & 0xffffff) === RUST) n++; return n; };
for (let i = 1; i < stops; i++) { s.say(`go_to_stop ${i}`); for (let k = 0; k < 150; k++) s.step(); const n = JSON.parse(s.say(`(nth !the_walk ${i}).stop_name`).replace(/ : String$/, '')); assert.equal(s.say('!trouble'), '"" : String', n); if (n !== 'The language') assert.equal(red(), 0, `something is wrong on the page ${n}`); else assert.ok(red() > 20, 'red is looked for in the wrong way'); }
s.say('walk_at := 0 - 1'); for (const n of ['How to write it', 'How to paint']) { s.say(`go_to_thing "${n}"`); for (let k = 0; k < 150; k++) s.step(); assert.equal(s.say('!trouble'), '"" : String', n); }
// The map: from afar chapters and regions go by their names, which look equally large from everywhere; a name
// gives way to those of its parts; a click on one leads there, and close by there are none.
const plain = (e) => JSON.parse('[' + s.say(e).replace(/ : [^:]*$/, '').replace(/[()]/g, '') + ']'), click = (x, y) => { s.step([[1, x, y, 0]]); s.step([[2, x, y, 0]]); s.step([[3, x, y, 0]]); };
const letters = (x, y) => { let n = 0; for (let j = y - 14; j < y + 2; j++) for (let i = x; i < x + 40; i++) { const c = s.m.M[0xE00000 + j * 1920 + i]; if ((c & 255) > 150 && ((c >> 8) & 255) > 120) n++; } return n; };
s.say('follow "place:everything"'); for (let k = 0; k < 200; k++) s.step(); s.still(); s.step(); assert.equal(s.say('!trouble'), '"" : String');
{ const [seen] = plain('map (\\n -> match find_region n with | Some (r : Region) -> r.parts_seen | None -> 0 - 1) ["the source", "the book"]'); assert.deepEqual(seen, [256, 0], 'the chapters go by their names, the pages do not yet');
  const [x, y] = plain('match find_thing "source:compiler" with | Some (t : Thing) -> (sx (t.tx + u 660) >> 8, sy (t.ty + u 80) >> 8) | None -> (0, 0)'), [bx, by] = plain('match find_region "the book" with | Some (r : Region) -> (sx (fst r.region_at) >> 8, sy (snd r.region_at) >> 8) | None -> (0, 0)');
  assert.ok(letters(x, y) > 20, 'compiler stands there'); assert.ok(letters(bx - 20, by + 24) > 20, 'the book stands there'); assert.ok(letters(x, y + 40) < 5, 'and nothing below it'); s.still(false);
  click(x + 12, y - 4); for (let k = 0; k < 200; k++) s.step(); const [w, close] = plain('match find_thing "source:compiler" with | Some (t : Thing) -> (size_of t.tw >> 8, flag (visible t.tx t.ty (t.tx + t.tw) (t.ty + t.th))) | None -> (0, 0)'); assert.ok(close === 1 && w > 900, `the chapter fills the window: ${w}`);
  // there definitions go by their names, and a click on one leads to its text
  const [u, v] = plain('match tbl_get stones "build_image" with | Some (o : Stone) -> (sx o.bx >> 8, sy (o.by + u 19) >> 8) | None -> (0, 0)'); assert.ok(letters(u, v) > 20, 'build_image stands there');
  click(u + 12, v - 4); for (let k = 0; k < 200; k++) s.step(); assert.equal(s.say('match tbl_get stones "build_image" with | Some (o : Stone) -> visible o.bx o.by (o.bx + o.bw) (o.by + o.bh) && size_of (u 15) > 2000 && when_unread (code_size_on_plain * 3 / 2) == 0 | None -> False'), 'True : Bool', 'its text can be read');
  s.say('go_to_thing "The law"'); for (let k = 0; k < 200; k++) s.step(); assert.ok(plain('view.zoom')[0] > plain('posts_until')[0], 'a page that can be read needs no such name'); assert.equal(s.say('!trouble'), '"" : String'); }
// and each of the things to begin with can be painted
const live = JSON.parse(s.say('map fst first_texts').replace(/ : List String$/, '')); assert.ok(live.length >= 5); for (const n of live) assert.match(s.say(`(match assoc ${JSON.stringify(n)} first_texts with | Some t -> (match ask_for t with | Reply t v -> show_ty t | Refused m -> fail m) | None -> fail "none")`), /^"(Int -> Int -> Unit)"/, n);
console.log(`tour: ${names.length} things looked at in a window of 1920 x 1080 without trouble, and ${stops - 1} stops of the walk on which nothing is wrong, ${((performance.now() - t0) / 1000).toFixed(1)} s; the dearest is ${where}, ${most.toFixed(0)}M instructions a frame`);
