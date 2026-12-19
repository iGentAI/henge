// Light sent back: in the henge that stands on the plain, and on the small ground of the first
// page, with the same functions that the buttons call.
import assert from 'node:assert/strict';
import { wake } from './look.mjs';

// (what the world refuses to do is an error here)
const s = wake(1280, 800), say = (e) => { const r = s.say(e); assert.ok(!r.startsWith('!'), `${e}: ${r}`); return r; }, num = (e) => +say(e).split(' ')[0].replace('(', '');
s.step([[7, 0, 0, 0]]); s.still();
say('add_definition "the_show = match !the_henge with\\n  | Some (s : Show) -> s\\n  | None -> fail \\"no henge\\""');
// all that light can change: the stones, the words it has written, what the sky has got, where the light is
say('add_definition "digest : Unit -> (Int, Int, Int, Int, Int, Int)\\ndigest () =\\n  let s = the_show\\n  let sky = s.sky_of\\n  let lean = s.plan.works_of.lean\\n  (fold (\\\\h i -> h * 31 + lean.[i]) 7 (range 0 (len lean - 1)), fold (\\\\h r -> h * 1664525 + light_reg sky r) (light_pc sky) (range 0 15), sky.steer, sky.sent, sky.strikes_cell.[0], s.on_wire * 4096 + s.along)"');
const digest = () => say('digest ()').split(' : ')[0];

// gcd by light: some way forward, remembered at several places; then back through all of them
say('set_task the_show "gcd 1071 462"');
const at = []; for (let i = 0; i < 12; i++) { at.push([num('the_show.sky_of.day'), digest()]); say('move_on the_show 777777'); }
// (Where light stands just at a stone, it has struck it if it was going on, and not yet if it was going
// back. So to compare, it is turned round and goes on by no cell at all.)
assert.equal(say('turn_round the_show'), '() : Unit');
for (let i = 11; i >= 0; i--) {
  say('move_on the_show 777777'); say('turn_round the_show'); say('move_on the_show 0');
  assert.equal(digest(), at[i][1], `place ${i} on the way back`); assert.equal(num('the_show.sky_of.day'), at[i][0]); say('turn_round the_show');
}
assert.equal(new Set(at.map((a) => a[1])).size, 12);
say('move_on the_show 5'); assert.match(say('the_show.remark'), /There it began/); assert.equal(say('(the_show.backwards, the_show.going)'), '(False, False) : (Bool, Bool)');

// to the end, and from the end back to the question, and again to the same answer
const finish = () => { for (let i = 0; i < 400 && say('the_show.told') === '"" : String'; i++) say('move_on the_show 40000000'); return say('the_show.told'); };
const answer = finish(), end = digest(), days = num('the_show.sky_of.day'); assert.equal(answer, '"21 : Int" : String');
say('turn_round the_show'); assert.equal(say('the_show.told'), '"" : String');
for (let i = 0; i < 400 && say('the_show.remark') === '"" : String'; i++) say('move_on the_show 40000000');
assert.equal(digest(), at[0][1]); assert.equal(num('the_show.sky_of.day'), 0); assert.equal(num('the_show.sky_of.sent'), 0);
assert.equal(finish(), answer); assert.equal(digest(), end); assert.equal(num('the_show.sky_of.day'), days);

// small grounds full of stones, with light sent at all times and by several lamps, until most of it
// is gone: so that lights meet at a stone in the same tick as well
let seed = 11; const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor(seed / 4294967296 * n); };
say('add_definition "ground = read_patch \\"./.\\" True"');
say('add_definition "on_ground () = (write_patch ground, ground.ticks, map (\\\\(q : Photon) -> [q.ph_x, q.ph_y, q.ph_h]) (filter (\\\\(q : Photon) -> q.left_at < 0) ground.lights))"');
say('add_definition "lamps () = for i = 0 to len ground.pieces - 1 do if ground.pieces.[i] >= 5 then send_from ground i"');
let sent = 0, kinds = 0;
for (let round = 0; round < 6; round++) {
  const rows = []; for (let y = 0; y < 10; y++) { let r = ''; for (let x = 0; x < 14; x++) r += y === 0 || y === 9 || x === 0 || x === 13 ? '.' : '....ooOO()<v'[rnd(12)]; rows.push(r); }
  say(`redefine (match get_global "ground" with | Some g -> g) "ground = read_patch \\"${rows.join('/')}\\" True"`);
  const before = say('write_patch ground'), seen = []; for (let i = 0; i < 80; i++) { if (i < 50 && i % 7 < 2) say('lamps ()'); seen.push(say('on_ground ()')); say('tick_on ground'); }
  sent += num('length ground.lights'); kinds += new Set(seen.map((x) => x.split('"')[1])).size;
  say('turn_light ground');
  for (let i = 79; i >= 0; i--) { say('tick_back ground'); assert.equal(say('on_ground ()'), seen[i], `ground ${round}, tick ${i} on the way back`); }
  say('tick_back ground'); assert.equal(say('write_patch ground'), before); assert.equal(say('ground.lights == []'), 'True : Bool');
}
assert.ok(kinds > 300, `only ${kinds} different states`);
console.log(`back: ${days} days of gcd undone and done again, every stone and register the same; and ${sent} lights on six small grounds, through ${kinds} different states`);
