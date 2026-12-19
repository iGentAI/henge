// Runs every test in turn and says how it went:  node test/all.mjs [names...]
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const all = ['machine', 'stage0', 'parse', 'order', 'programs', 'memory', 'fixpoint', 'ink', 'plain', 'light', 'ground', 'lintel', 'living', 'past', 'why', 'suppose', 'anatomy', 'finding', 'desk', 'proving', 'code', 'back', 'small', 'letters', 'copies', 'tour', 'monkey', 'spoil', 'settled', 'elsewhere', 'raising', 'follow', 'worlds', 'large', 'second'];
const names = process.argv.length > 2 ? process.argv.slice(2) : all;
let failed = 0;
for (const n of names) {
  const t = performance.now(), r = spawnSync('node', ['--stack-size=50000', path.join(here, `${n}.test.mjs`)], { encoding: 'utf8', timeout: 1200000 });
  const ok = r.status === 0; if (!ok) failed++;
  const last = (r.stdout.trim().split('\n').pop() || '').slice(0, 150);
  console.log(`${ok ? 'ok    ' : 'FAILED'} ${n.padEnd(9)} ${((performance.now() - t) / 1000).toFixed(1).padStart(6)}s  ${ok ? last : (r.stderr || r.stdout).trim().split('\n').filter((l) => /Error|FAILED|assert/.test(l)).slice(0, 3).join(' | ').slice(0, 400)}`);
}
console.log(failed ? `${failed} of ${names.length} FAILED` : `all ${names.length} pass`);
process.exit(failed ? 1 : 0);
