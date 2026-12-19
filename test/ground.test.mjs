// The plan of the stone machine on the lattice.
import assert from 'node:assert/strict';
import { chapters } from '../boot/run0.js';
import { readText } from '../host/door.js';
import { buildImage, boot, extraChapter } from './lib.mjs';
import { profile, namesOf } from './profile.mjs';
import { groundPicture } from './ground-picture.mjs';
const list = [...chapters().filter((c) => !/90-henge/.test(c.file)), extraChapter('./ground.sn')];
const { mem, world } = buildImage(list, 'ground_main', true, []);
const m = boot(mem);
const t = performance.now();
for (;;) { m.run(3e11); assert.ok(m.halted, 'still running at ' + m.icount); if (m.M[64] === 13) console.log(((performance.now() - t) / 1000).toFixed(1) + 's', readText(m, m.M[65])); else break; if (process.argv[2] === 'look' && readText(m, m.M[65]).includes(process.argv[3])) { groundPicture(m, process.argv[4]); groundPicture(m, process.argv[5], 600, 640, 150, 110, 8); break; } if (process.argv[2] === 'profile' && /after annealing/.test(readText(m, m.M[65]))) { m.run(1e9); const r = profile(m, namesOf(world), 3000000, 300, () => false); console.log(r.own, '\n', r.inclusive); } }
const got = readText(m, m.M[65]);
const at = /FAILED.* at (\d+) (\d+) heading/.exec(got);
if (at && process.argv[2] === 'look') { groundPicture(m, process.argv[4]); groundPicture(m, process.argv[5], +at[1] - 60, +at[2] - 45, 120, 90, 10); }
assert.ok(/light arrives rightly along all/.test(got), got);
console.log(got, '\n' + (m.icount / 1e6).toFixed(0) + 'M instructions,', (performance.now() - t).toFixed(0), 'ms');
