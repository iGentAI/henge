// How fast is the machine? Hand-assembled kernels, interpreter and JIT.
import { Machine, OP, enc1, enc2 } from '../host/machine.js';

function asm(build) {
  const code = [0], labels = {}, fix = [];
  const o = {
    op: (n, rd, ra, rb, imm = 0) => code.push(enc1(OP[n], rd, ra, rb, imm)),
    j: (n, rd, l) => { fix.push([code.length, OP[n], rd, l]); code.push(0); },
    label: (l) => { labels[l] = code.length; },
    fn: (l) => { code.push(enc2(OP.MARK, 0, 0)); labels[l] = code.length; },
    lui: (rd, v) => code.push(enc2(OP.LUI, rd, v >> 9)),
    halt: () => code.push(enc2(OP.HALT, 0, 0)),
  };
  build(o);
  for (const [i, op, rd, l] of fix) code[i] = enc2(op, rd, labels[l] - i - 1);
  code[0] = enc2(OP.JAL, 0, labels.main - 1);
  return code;
}
const programs = {
  'fib 35 (calls)': asm((o) => {
    o.fn('fib');
    o.op('LT', 2, 1, 0, 2); o.j('BZ', 2, 'rec'); o.op('JR', 0, 15, 0);
    o.label('rec'); o.op('ADD', 14, 14, 0, -3); o.op('ST', 15, 14, 0, 0); o.op('ST', 1, 14, 0, 1);
    o.op('ADD', 1, 1, 0, -1); o.j('JAL', 15, 'fib'); o.op('ST', 1, 14, 0, 2); o.op('LD', 1, 14, 0, 1); o.op('ADD', 1, 1, 0, -2); o.j('JAL', 15, 'fib');
    o.op('LD', 2, 14, 0, 2); o.op('ADD', 1, 1, 2); o.op('LD', 15, 14, 0, 0); o.op('ADD', 14, 14, 0, 3); o.op('JR', 0, 15, 0);
    o.label('main'); o.op('ADD', 14, 0, 0, 16000); o.op('ADD', 1, 0, 0, 35); o.j('JAL', 15, 'fib'); o.halt();
  }),
  'fill 2M words x 100': asm((o) => {
    o.label('main'); o.op('ADD', 5, 0, 0, 100); o.label('outer'); o.lui(1, 1 << 22); o.lui(2, (1 << 22) + (1 << 21)); o.op('ADD', 3, 0, 0, 77);
    o.label('top'); o.op('ST', 3, 1, 0, 0); o.op('ADD', 1, 1, 0, 1); o.op('LTU', 4, 1, 2); o.j('BNZ', 4, 'top');
    o.op('ADD', 5, 5, 0, -1); o.j('BNZ', 5, 'outer'); o.halt();
  }),
  'blend 2M pixels x 20': asm((o) => {
    o.label('main'); o.lui(9, 0x00ff0000); o.op('ADD', 9, 9, 0, 255); o.op('ADD', 5, 0, 0, 20); o.label('outer'); o.lui(1, 1 << 22); o.lui(2, (1 << 22) + (1 << 21)); o.op('ADD', 3, 0, 0, 1234);
    o.label('top'); o.op('LD', 6, 1, 0, 0); o.op('AND', 7, 6, 9); o.op('MUL', 7, 7, 0, 200); o.op('SHR', 7, 7, 0, 8); o.op('AND', 7, 7, 9); o.op('SHR', 8, 6, 0, 8); o.op('AND', 8, 8, 9); o.op('MUL', 8, 8, 0, 200);
    o.op('XOR', 8, 8, 7); o.op('ADD', 8, 8, 3); o.op('ST', 8, 1, 0, 0); o.op('ADD', 1, 1, 0, 1); o.op('LTU', 4, 1, 2); o.j('BNZ', 4, 'top');
    o.op('ADD', 5, 5, 0, -1); o.j('BNZ', 5, 'outer'); o.halt();
  }),
};
for (const [name, code] of Object.entries(programs)) for (const jit of [false, true]) {
  const m = new Machine({ jit });
  m.M.set(code);
  const t = performance.now(); m.run(jit ? 1e12 : 1e8); const ms = performance.now() - t;
  console.log(`${name.padEnd(24)} ${jit ? 'jit   ' : 'interp'} ${(m.icount / 1e6).toFixed(0).padStart(6)}M instr ${ms.toFixed(0).padStart(6)} ms  ${(m.icount / ms / 1000).toFixed(0).padStart(6)} MIPS ${m.halted ? 'r1=' + m.R[1] : ''}`);
}
