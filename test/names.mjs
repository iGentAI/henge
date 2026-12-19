// Lists names defined more than once across chapters (all names are global in Sarsen).
import { chapters } from '../boot/run0.js';
const seen = new Map();
for (const c of chapters()) for (const m of c.text.matchAll(/^([a-z_][A-Za-z0-9_']*)[^\n]*?(?<![<>=!:])=(?!=)/gm)) { const n = m[1]; if (['type', 'alias'].includes(n)) continue; (seen.get(n) || seen.set(n, new Set()).get(n)).add(c.file); }
for (const c of chapters()) { const here = new Map(); for (const m of c.text.matchAll(/^([a-z_][A-Za-z0-9_']*) .*?(?<![<>=!:])=(?!=)/gm)) here.set(m[1], (here.get(m[1]) || 0) + 1); for (const [n, k] of here) if (k > 1 && !['type', 'alias'].includes(n)) console.log(n, 'twice in', c.file); }
for (const [n, s] of seen) if (s.size > 1) console.log(n, [...s].join(' '));
