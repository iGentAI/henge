// Where does a booted world spend its time?
//   node where.mjs 'expression to say first' [frames]
import { owners, wake } from './look.mjs';
const s = wake(+(process.env.W || 1280), +(process.env.H || 800)); s.step([[7, 0, 0, 0]]);
const who = owners(s);
for (const e of process.argv[2].split(' ;; ')) console.log(e, '→', s.say(e));
const t1 = performance.now(), i1 = s.m.icount; for (let i = 0; i < 30; i++) s.step();
console.log(((performance.now() - t1) / 30).toFixed(1) + ' ms a frame,', ((s.m.icount - i1) / 1000 / (performance.now() - t1)).toFixed(0), 'million instructions a second');
const own = {}; let n = 0; const t0 = s.m.icount, frames = +(process.argv[3] || 10);
s.watch = (pc) => { const w = who(pc); own[w] = (own[w] || 0) + 1; n++; };
for (let i = 0; i < frames; i++) s.step();
console.log(((s.m.icount - t0) / 1e6 / frames).toFixed(1) + 'M instructions a frame');
console.log(Object.entries(own).sort((a, b) => b[1] - a[1]).slice(0, +(process.env.TOP || 24)).map(([k, v]) => `${k} ${(100 * v / n).toFixed(1)}%`).join(', '));
