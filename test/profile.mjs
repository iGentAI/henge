// Samples the program counter and reports which definitions the time goes to.
export function profile(m, names, step, samples, between) {
  const own = {}, who = (pc) => { let a = pc; while (a > 0 && (m.M[a] >>> 27) !== 31) a--; return names[m.M[a] & 0x7fffff] || 'routine'; };
  const incl = {}; let n = 0;
  while (n < samples) {
    m.run(step + (n * 7919) % 997, true);
    if (m.halted) { if (!between(m)) break; continue; }
    n++;
    const w = who(m.pc); own[w] = (own[w] || 0) + 1;
    const seen = new Set([w]);
    for (let s = m.R[14] & 0xffffff, k = 0; s < 0xCFFFF0 && k < 3000; s++, k++) { const v = m.M[s]; if (v > 0x4000 && v < m.M[22]) { const c = m.M[v - 1], op = c >>> 27; if ((op === 18 || op === 17) && ((c >>> 23) & 15) === 15) seen.add(who(v)); } }
    for (const f of seen) incl[f] = (incl[f] || 0) + 1;
  }
  const top = (t) => Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => `${k} ${(100 * v / n).toFixed(0)}%`).join(', ');
  return { own: top(own), inclusive: top(incl), n };
}
export const namesOf = (world) => world.$ids.$items.slice(0, world.$ids.$count).map((g) => g.$gname);
