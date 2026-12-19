// The large proof: that the stones of the henge, all of them, do what they are there for.
import assert from 'node:assert/strict';
import { chapters } from '../boot/run0.js';
import { readText } from '../host/door.js';
import { buildImage, boot, extraChapter } from './lib.mjs';
const working = process.argv[2] === 'show', list = chapters().filter((c) => !/90-henge/.test(c.file)).map((c) => (working ? { ...c, text: c.text.replace('go_on_unproved = False', 'go_on_unproved = True') } : c));
const { mem, world } = buildImage([...list, extraChapter('./large.sn')], 'large_main', true);
const m = boot(mem), t = performance.now(); let said = [];
for (;;) { m.run(4e11); assert.ok(m.halted, 'this takes too long'); const what = m.M[64]; if (what === 13) { const s = readText(m, m.M[65]); said.push(s); if (process.argv[2]) console.log(((performance.now() - t) / 1000).toFixed(1) + 's', s); continue; } if (what === 3) { m.invalidate(m.M[65], m.M[66]); continue; } if (what === 14) { m.M[65] = 0; continue; } break; }
const got = readText(m, m.M[65]);
if (got !== 'done') { const ids = world.$ids ?? world.f8 ?? null, list = ids ? Array.from(ids.$items ?? []) : []; const g = list.find((x) => x && x.$entry === m.M[51]); console.log(`${got}\n   in ${g ? g.$gname : 'code at ' + m.M[51].toString(16)}`); process.exit(1); } console.log(`large: ${said[said.length - 1]}; ${(m.icount / 1e6).toFixed(0)}M instructions, ${((performance.now() - t) / 1000).toFixed(1)} s`);
