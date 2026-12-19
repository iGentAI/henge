// Takes one frame of a view apart, exactly: node test/anatomy-of.mjs 'go_to_stop 0' 'go_to_thing \"Ask why\"' ...
import { owners, wake } from './look.mjs';
const s = wake(+(process.env.W || 1280), +(process.env.H || 800)), { past } = s; s.step([[7, 0, 0, 0]]); const who = owners(s);
for (const e of process.argv.slice(2)) {
  s.say(e); for (let i = 0; i < 110; i++) s.step();
  past.recordFrame(past.count - 2); const { t, k } = past.calls(), n = past.n, incl = new Map(), own = new Map(), times = new Map(), under = [];
  for (let i = 0; i < k; i++) {
    const [b, e2, d, f, o] = t.subarray(5 * i, 5 * i + 5), name = who(f); under.length = d; own.set(name, (own.get(name) || 0) + o); times.set(name, (times.get(name) || 0) + 1);
    if (!under.includes(name)) incl.set(name, (incl.get(name) || 0) + e2 - b); under.push(name);
  }
  const show = (m, k) => [...m].filter(([x]) => !['run_plain', 'frame', 'paint_plain', 'iter', 'safely', 'routine', 'on_glass'].includes(x)).sort((a, b) => b[1] - a[1]).slice(0, k).map(([x, v]) => `${x} ${(v / 1e6).toFixed(1)}`).join(', ');
  console.log(`${e}: ${(n / 1e6).toFixed(1)}M\n   with what they call: ${show(incl, 16)}\n   by themselves: ${show(own, 10)}`);
}
