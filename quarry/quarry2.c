// The Quarry, for the world of sunwise and widdershins stones.
//
// Law: light goes straight; a stone turns it a quarter turn, sunwise (right) or widdershins
// (left); a balanced stone does so by turns. Fixed turning stones make one-way wires, so a
// circuit is a set of balanced stones and a partial injection from out-ports to in-ports.
//
// Sides 0 W, 1 N, 2 E, 3 S name where light enters or leaves a stone.
//   state 0 (widdershins next): enter side x, leave by side x+1 mod 4
//   state 1 (sunwise next):     enter side x, leave by side x-1 mod 4 ; then the state flips.
//
// Wires are chosen lazily: only when the photon of a specified transition reaches an
// undecided out-port do we branch. This makes the search exhaustive yet small.
//
//   usage: quarry2 <maxStones> <maxStrikes> [spec|all]
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAXN 5
#define MAXT 32

typedef struct { const char *name; const char *text; } SpecText;
// transitions: INPORT STATE > OUTPORT STATE. States named by digits are stored values
// (must be distinct); capitals are transient.
static SpecText specs[] = {
  {"toggle",       "u 0 > v 1 ; u 1 > v 0"},
  {"read",         "i 0 > a 0 ; i 1 > b 1"},
  {"merge",        "a 0 > o 0 ; b 1 > o 1"},
  {"write",        "w 0 > v 0 ; x 0 > v 1"},
  {"readclear",    "r 0 > a 0 ; r 1 > b 0"},
  {"swap",         "p 0 > a 0 ; p 1 > b 0 ; q 0 > a 1 ; q 1 > b 1"},
  {"read+T",       "i 0 > a 0 ; i 1 > b 1 ; u 0 > v 1 ; u 1 > v 0"},
  {"merge+T",      "a 0 > o 0 ; b 1 > o 1 ; u 0 > v 1 ; u 1 > v 0"},
  {"read+merge",   "i 0 > a 0 ; i 1 > b 1 ; c 0 > o 0 ; d 1 > o 1"},
  {"read+merge+T", "i 0 > a 0 ; i 1 > b 1 ; c 0 > o 0 ; d 1 > o 1 ; u 0 > v 1 ; u 1 > v 0"},
  {"2read+T",      "i 0 > a 0 ; i 1 > b 1 ; j 0 > c 0 ; j 1 > d 1 ; u 0 > v 1 ; u 1 > v 0"},
  {"read+write",   "i 0 > a 0 ; i 1 > b 1 ; w 0 > v 0 ; x 0 > v 1"},
  {"readclear+write", "r 0 > a 0 ; r 1 > b 0 ; w 0 > v 0 ; x 0 > v 1"},
  {"readclear+T",  "r 0 > a 0 ; r 1 > b 0 ; u 0 > v 1 ; u 1 > v 0"},
  {"readclear+set","r 0 > a 0 ; r 1 > b 0 ; u 0 > v 1"},
  {"wipe+read+set","r 0 > c 0 ; r 1 > d 0 ; u 0 > v 1 ; i 0 > a 0 ; i 1 > b 1"},
  {"wipe+read+T",  "r 0 > c 0 ; r 1 > d 0 ; u 0 > v 1 ; u 1 > v 0 ; i 0 > a 0 ; i 1 > b 1"},
  {"swap+read",    "p 0 > a 0 ; p 1 > b 0 ; q 0 > a 1 ; q 1 > b 1 ; i 0 > c 0 ; i 1 > d 1"},
  {"site",         "i 0 > a 0 ; i 1 > b 1 ; c 0 > o 0 ; d 1 > o 1 ; u 0 > v 1 ; u 1 > v 0"},
  {"swap+site",    "p 0 > a 0 ; p 1 > b 0 ; q 0 > a 1 ; q 1 > b 1 ; i 0 > e 0 ; i 1 > f 1 ; c 0 > o 0 ; d 1 > o 1"},
  {"2swap",        "p 0 > a 0 ; p 1 > b 0 ; q 0 > a 1 ; q 1 > b 1 ; r 0 > c 0 ; r 1 > d 0 ; s 0 > c 1 ; s 1 > d 1"},
  {"guest",        "p 0 > x 0 ; q 0 > x 1 ; y 0 > a 0 ; y 1 > b 0"},
  {"call2",        "a I > q A ; r A > b I ; c I > q C ; r C > d I"},
  {"call3",        "a I > q A ; r A > b I ; c I > q C ; r C > d I ; e I > q E ; r E > f I"},
  {"call2v",       "a I > q A ; r A > b I ; s A > c I ; d I > q D ; r D > e I ; s D > f I"},
  {"and",          "i 00 > a 00 ; i 01 > a 01 ; i 10 > a 10 ; i 11 > b 11"},
  {NULL, NULL}
};

typedef struct { int p, s, q, t; } Tr;
static Tr tr[MAXT]; static int ntr, nin, nout, nstates;
static char iname[32][8], oname[32][8], sname[32][8];
static int intern(char tab[][8], int *cnt, const char *w) { for (int i = 0; i < *cnt; i++) if (!strcmp(tab[i], w)) return i; strcpy(tab[*cnt], w); return (*cnt)++; }
static void parse(const char *t) {
  char buf[1024]; strcpy(buf, t); ntr = nin = nout = nstates = 0; int k = 0; Tr cur;
  for (char *tok = strtok(buf, " ;>"); tok; tok = strtok(NULL, " ;>")) {
    if (k == 0) cur.p = intern(iname, &nin, tok);
    if (k == 1) cur.s = intern(sname, &nstates, tok);
    if (k == 2) cur.q = intern(oname, &nout, tok);
    if (k == 3) { cur.t = intern(sname, &nstates, tok); tr[ntr++] = cur; }
    k = (k + 1) & 3;
  }
}

#define FREE (-1)
static int N, limit;                       // stones available, strike budget
static int wire[4 * MAXN];                 // out-port -> in-port, or 100+abstract out, or FREE
static int fed[4 * MAXN];                  // in-port already has a source
static int entry[32], leave[32], stateMap[32];
static int used;                           // stones touched so far (symmetry breaking)
static long found, steps; static int bestWire[4 * MAXN], bestEntry[32], bestState[32];
static long maxSteps = 4000000000L;

static int persistent(int s) { return sname[s][0] >= '0' && sname[s][0] <= '9'; }
static int clashes(int s, int c) { if (!persistent(s)) return 0; for (int i = 0; i < nstates; i++) if (i != s && persistent(i) && stateMap[i] == c) return 1; return 0; }

static void begin(int i, int budget);

static void walk(int i, int x, int s, int budget) {     // photon about to enter in-port x
  if (found || budget <= 0 || ++steps > maxSteps) return;
  int k = x >> 2, side = x & 3, b = (s >> k) & 1;
  int out = (k << 2) | ((side + (b ? 3 : 1)) & 3);
  s ^= 1 << k; budget--;
  if (wire[out] >= 100) {                               // leaves the network
    Tr *t = &tr[i];
    if (wire[out] - 100 != t->q) return;
    if (stateMap[t->t] >= 0) { if (stateMap[t->t] == s) begin(i + 1, budget); return; }
    if (clashes(t->t, s)) return;
    stateMap[t->t] = s; begin(i + 1, budget); if (!found) stateMap[t->t] = FREE; return;
  }
  if (wire[out] != FREE) { walk(i, wire[out], s, budget); return; }
  Tr *t = &tr[i];
  if (leave[t->q] == FREE && (stateMap[t->t] == s || (stateMap[t->t] == FREE && !clashes(t->t, s)))) {
    int fresh = stateMap[t->t] == FREE;
    leave[t->q] = out; wire[out] = 100 + t->q; stateMap[t->t] = s;
    begin(i + 1, budget);
    if (found) return;
    leave[t->q] = FREE; wire[out] = FREE; if (fresh) stateMap[t->t] = FREE;
  }
  int top = used < N ? used + 1 : N;
  for (int k2 = 0; k2 < top; k2++) for (int sd = 0; sd < 4; sd++) {
    int in = k2 * 4 + sd; if (fed[in]) continue;
    if (k2 == used && sd) break;                        // a new stone is entered from its west, without loss of generality
    int u = used; if (k2 == used) used++;
    wire[out] = in; fed[in] = 1;
    walk(i, in, s, budget);
    if (found) return;
    wire[out] = FREE; fed[in] = 0; used = u;
  }
}

static void begin(int i, int budget) {
  if (found) return;
  if (i == ntr) { found = 1; memcpy(bestWire, wire, sizeof wire); memcpy(bestEntry, entry, sizeof entry); memcpy(bestState, stateMap, sizeof stateMap); return; }
  Tr *t = &tr[i];
  if (stateMap[t->s] == FREE) {
    for (int s = 0; s < (1 << N); s++) if (!clashes(t->s, s)) { stateMap[t->s] = s; begin(i, budget); if (found) return; }
    stateMap[t->s] = FREE; return;
  }
  if (entry[t->p] != FREE) { walk(i, entry[t->p], stateMap[t->s], budget); return; }
  int top = used < N ? used + 1 : N;
  for (int k = 0; k < top; k++) for (int sd = 0; sd < 4; sd++) {
    int in = k * 4 + sd; if (fed[in]) continue;
    if (k == used && sd) break;
    int u = used; if (k == used) used++;
    entry[t->p] = in; fed[in] = 1;
    walk(i, in, stateMap[t->s], budget);
    if (found) return;
    entry[t->p] = FREE; fed[in] = 0; used = u;
  }
}

int main(int argc, char **argv) {
  int maxn = argc > 1 ? atoi(argv[1]) : 2, maxk = argc > 2 ? atoi(argv[2]) : 12;
  const char *only = argc > 3 && strcmp(argv[3], "all") ? argv[3] : NULL;
  if (maxn < 1 || maxn > MAXN || maxk < 1) { fprintf(stderr, "stones 1..%d\n", MAXN); return 2; }
  const char *sn = "WNES";
  for (SpecText *sp = specs; sp->name; sp++) {
    if (only && strcmp(only, sp->name)) continue;
    parse(sp->text); int done = 0;
    for (N = 1; N <= maxn && !done; N++) {
      if (4 * N < nin || 4 * N < nout) continue;
      int complete = 1;
      for (limit = ntr; limit <= maxk && !done; limit++) {
        memset(wire, -1, sizeof wire); memset(fed, 0, sizeof fed); memset(entry, -1, sizeof entry); memset(leave, -1, sizeof leave); memset(stateMap, -1, sizeof stateMap);
        used = 0; found = 0; steps = 0; begin(0, limit);
        if (steps > maxSteps) complete = 0;
        if (found) {
          done = 1;
          printf("%-16s %d stones, %d strikes\n   in :", sp->name, N, limit);
          for (int i = 0; i < nin; i++) printf(" %s=%d%c", iname[i], bestEntry[i] >> 2, sn[bestEntry[i] & 3]);
          printf("\n   wires:"); for (int i = 0; i < 4 * N; i++) if (bestWire[i] >= 0) { if (bestWire[i] >= 100) printf(" %d%c>%s", i >> 2, sn[i & 3], oname[bestWire[i] - 100]); else printf(" %d%c>%d%c", i >> 2, sn[i & 3], bestWire[i] >> 2, sn[bestWire[i] & 3]); }
          printf("\n   states:"); for (int i = 0; i < nstates; i++) { printf(" %s=", sname[i]); for (int k = 0; k < N; k++) putchar('0' + ((bestState[i] >> k) & 1)); }
          printf("\n"); fflush(stdout);
        }
      }
      if (!done) { printf("%-16s none with %d stones and at most %d strikes%s\n", sp->name, N, maxk, complete ? "" : " (search truncated)"); fflush(stdout); }
    }
  }
  return 0;
}
