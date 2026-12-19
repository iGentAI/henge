// The interpreter defines the machine; the translator must agree with it exactly.
import { Machine, OP, enc1, enc2, disasm } from '../host/machine.js';
import assert from 'node:assert/strict';

let seed = 12345;
const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor((seed / 4294967296) * n); };

// Random structured programs: functions made of arithmetic, memory traffic, forward
// branches, bounded loops and calls.
function program() {
  const code = [];
  const at = () => code.length;
  const put = (w) => code.push(w);
  const interesting = [0, 1, -1, 2, 31, 32, 33, 255, 16383, -16384];
  const arith = () => {
    const op = rnd(15), rd = rnd(9), ra = rnd(9), rb = rnd(3) ? rnd(9) : 0, imm = rnd(2) ? 0 : interesting[rnd(10)];
    put(enc1(op, rd, ra, rb, imm));
  };
  const block = (depth, fns) => {
    for (let i = 0, n = 1 + rnd(5); i < n; i++) {
      const k = rnd(12);
      if (k < 6 || depth > 3) arith();
      else if (k === 6) put(enc1(OP.LD, 1 + rnd(8), rnd(9), 0, 100));
      else if (k === 7) { put(enc1(OP.AND, 9, rnd(9), 0, 0xff)); put(enc1(OP.ST, rnd(9), 9, 0, 8192)); }
      else if (k === 8) put(enc2(OP.LUI, 1 + rnd(8), rnd(1 << 23)));
      else if (k === 9) {                                       // if / else
        const b = at(); put(0); block(depth + 1, fns); const j = at(); put(0);
        code[b] = enc2(rnd(2) ? OP.BZ : OP.BNZ, rnd(9), at() - b - 1); block(depth + 1, fns);
        code[j] = enc2(OP.JAL, 0, at() - j - 1); arith();
      } else if (k === 10) {                                    // counted loop, counters by depth
        const c = 10 + depth; put(enc1(OP.ADD, c, 0, 0, 1 + rnd(40)));
        const top = at(); block(depth + 1, []); put(enc1(OP.ADD, c, c, 0, -1)); put(enc2(OP.BNZ, c, top - at() - 1));
      } else if (fns.length) {                                  // call through memory stack
        const f = fns[rnd(fns.length)];
        put(enc1(OP.ADD, 14, 14, 0, -1)); put(enc1(OP.ST, 15, 14, 0, 0));
        if (rnd(2)) put(enc2(OP.JAL, 15, f - at() - 1)); else put(enc1(OP.JR, 15, 0, 0, f));
        put(enc1(OP.LD, 15, 14, 0, 0)); put(enc1(OP.ADD, 14, 14, 0, 1));
      } else arith();
    }
  };
  put(0);
  const fns = [];
  for (let i = 0; i < 4; i++) { put(enc2(OP.MARK, 0, i)); const f = at(); block(0, fns); put(enc1(OP.JR, 0, 15, 0, 0)); fns.push(f); }
  const main = at();
  put(enc1(OP.ADD, 14, 0, 0, 16000)); put(enc1(OP.ADD, 13, 0, 0, 60));
  const top = at(); block(0, fns); put(enc1(OP.ADD, 13, 13, 0, -1)); put(enc2(OP.BNZ, 13, top - at() - 1)); put(enc2(OP.HALT, 0, 0));
  code[0] = enc2(OP.JAL, 0, main - 1);
  return code;
}

// (c is for browsers that do not know tail calls; see machine.js)
const a = new Machine({ jit: false }), b = new Machine({ tail: true }), c = new Machine({ tail: false });
let total = 0, regions = 0;
for (let t = 0; t < 300; t++) {
  const code = program();
  if (code.length > 8000) continue;
  for (const m of [a, b, c]) { m.M.fill(0, 0, 20000); m.R.fill(0); m.pc = 0; m.icount = 0; m.halted = false; m.M.set(code, 0); }
  b.flush(); c.flush();
  // stop at a few exact instruction counts on the way, then run to the end
  const stops = [1000 + rnd(5000), 20000 + rnd(50000)];
  for (const s of stops) {
    for (const m of [a, b, c]) if (!m.halted) m.run(s - m.icount, true);
    for (const m of [b, c]) compare(m, code, t, 'at stop');
  }
  for (const m of [a, b, c]) if (!m.halted) m.run(3e6, true);
  for (const m of [b, c]) compare(m, code, t, 'at end');
  total += a.icount; regions += b.stats.regions;
}
function compare(b, code, t, where) {
  const same = a.pc === b.pc && a.icount === b.icount && a.halted === b.halted && a.R.subarray(0, 16).every((v, i) => v === b.R[i]) && a.M.subarray(0, 20000).every((v, i) => v === b.M[i]);
  if (!same) {
    console.log(code.map((w, i) => i + ': ' + disasm(w, i)).join('\n').slice(0, 6000));
    console.log('interp', a.pc, a.icount, a.halted, [...a.R.subarray(0, 16)]);
    console.log(b.tail ? 'jit   ' : 'jit, no tail calls', b.pc, b.icount, b.halted, [...b.R.subarray(0, 16)]);
    assert.fail(`program ${t} differs ${where}`);
  }
}
console.log(`machine: 300 random programs agree over ${total} instructions, ${regions} regions translated, with tail calls and without`);
