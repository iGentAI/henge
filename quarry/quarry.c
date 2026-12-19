// The Quarry: exhaustive search for minimal logic elements made of balanced stones.
//
// A network is n balanced stones (4n sides) and a partial matching on sides.
// Unmatched sides are external ports. One photon enters a port and leaves by a port.
//   state 0 '/' : partner = side ^ 1 ;  state 1 '\' : partner = 3 - side ; then flip.
// Sides: 0 W, 1 N, 2 E, 3 S.
//
// A specification is a list of transitions  (port, state) -> (port, state')  over
// abstract ports and abstract states. We look for an injective assignment of
// abstract ports to external ports, and an assignment of abstract states to stone
// states. States named by digits are stored values and must be distinct. States
// named by capitals are transient (the photon is inside an arm); since the photon's
// position already distinguishes them, they may share a stone configuration with
// another state.
//
//   usage: quarry <maxStones> [specName|all] [law]
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>

#define MAXN 4
#define MAXT 24

typedef struct { const char *name; const char *text; } SpecText;

// Each transition: PORT STATE > PORT STATE ;   ports lower case words, states words.
static SpecText specs[] = {
  {"toggle",    "u 0 > v 1 ; u 1 > v 0"},
  {"togglespur","u 0 > u 1 ; u 1 > u 0"},
  {"if+T",      "u 0 > v 1 ; u 1 > v 0 ; i 0 > a A ; a A > o 0 ; i 1 > b B ; b B > o 1"},
  {"ifspur+T",  "u 0 > v 1 ; u 1 > v 0 ; i 0 > a A ; a A > i 0 ; i 1 > b B ; b B > i 1"},
  {"if+Tspur",  "u 0 > u 1 ; u 1 > u 0 ; i 0 > a A ; a A > o 0 ; i 1 > b B ; b B > o 1"},
  {"read+T",    "u 0 > v 1 ; u 1 > v 0 ; i 0 > a 0 ; i 1 > b 1"},
  {"merge+T",   "u 0 > v 1 ; u 1 > v 0 ; a 0 > o 0 ; b 1 > o 1"},
  {"switch+T",  "u 0 > v 1 ; u 1 > v 0 ; p 0 > a 0 ; a 0 > p 0 ; p 1 > b 1 ; b 1 > p 1"},
  {"switch2+T", "u 0 > v 1 ; u 1 > v 0 ; p 0 > a 0 ; a 0 > p 0 ; p 1 > b 1 ; b 1 > p 1 ; q 0 > c 0 ; c 0 > q 0 ; q 1 > d 1 ; d 1 > q 1"},
  {"passrefl+T","u 0 > v 1 ; u 1 > v 0 ; a 0 > b 0 ; b 0 > a 0 ; a 1 > a 1 ; b 1 > b 1"},
  {"oneway+T",  "u 0 > v 1 ; u 1 > v 0 ; a 0 > b 0 ; a 1 > c 1 ; b 0 > a 0"},
  {"read+write","w 0 > v 0 ; x 0 > v 1 ; r 0 > a 0 ; r 1 > b 0"},
  {"write",     "w 0 > v 0 ; x 0 > v 1"},
  {"readclear", "r 0 > a 0 ; r 1 > b 0"},
  {"swaprail",  "p 0 > a 0 ; p 1 > b 0 ; q 0 > a 1 ; q 1 > b 1"},
  {"wipe+T",    "u 0 > v 1 ; u 1 > v 0 ; r 0 > a 0 ; r 1 > b 0"},
  {"wipe+if+T", "u 0 > v 1 ; u 1 > v 0 ; r 0 > x 0 ; r 1 > y 0 ; i 0 > a A ; a A > o 0 ; i 1 > b B ; b B > o 1"},
  {"wipe+read+T","u 0 > v 1 ; u 1 > v 0 ; r 0 > x 0 ; r 1 > y 0 ; i 0 > a 0 ; i 1 > b 1"},
  {"wipe+read+write","w 0 > v 0 ; x 0 > v 1 ; r 0 > y 0 ; r 1 > z 0 ; i 0 > a 0 ; i 1 > b 1"},
  {"2read+T",   "u 0 > v 1 ; u 1 > v 0 ; i 0 > a 0 ; i 1 > b 1 ; j 0 > c 0 ; j 1 > d 1"},
  {"2if+T",     "u 0 > v 1 ; u 1 > v 0 ; i 0 > a A ; a A > o 0 ; i 1 > b B ; b B > o 1 ; j 0 > c C ; c C > p 0 ; j 1 > d D ; d D > p 1"},
  {"read+merge","i 0 > a 0 ; i 1 > b 1 ; c 0 > o 0 ; d 1 > o 1"},
  {"rm+T",      "u 0 > v 1 ; u 1 > v 0 ; i 0 > a 0 ; i 1 > b 1 ; c 0 > o 0 ; d 1 > o 1"},
  {"call2",     "a I > q A ; r A > b I ; c I > q C ; r C > d I"},
  {"callspur2", "a I > q A ; q A > a I ; c I > q C ; q C > c I"},
  {"call2free", "a I > q A ; r A > b I ; c I > q C ; r C > d I"},
  {"crossbar+T","u 0 > v 1 ; u 1 > v 0 ; a 0 > c 0 ; b 0 > d 0 ; a 1 > d 1 ; b 1 > c 1"},
  {"cnot",      "a 0 > c 0 ; b 0 > d 1 ; a 1 > c 1 ; b 1 > d 0"},
  {NULL, NULL}
};

typedef struct { int p, s, q, t; } Tr;
static Tr tr[MAXT]; static int ntr, nports, nstates;
static char pname[32][16], sname[32][16];

static int intern(char tab[][16], int *n, const char *w) {
  for (int i = 0; i < *n; i++) if (!strcmp(tab[i], w)) return i;
  strcpy(tab[*n], w); return (*n)++;
}

static void parse(const char *t) {
  char buf[1024]; strcpy(buf, t); ntr = nports = nstates = 0;
  char *tok = strtok(buf, " ;>"); int k = 0; Tr cur;
  while (tok) {
    if (k == 0) cur.p = intern(pname, &nports, tok);
    if (k == 1) cur.s = intern(sname, &nstates, tok);
    if (k == 2) cur.q = intern(pname, &nports, tok);
    if (k == 3) { cur.t = intern(sname, &nstates, tok); tr[ntr++] = cur; }
    k = (k + 1) & 3; tok = strtok(NULL, " ;>");
  }
}

// Candidate laws: out[state][side], flip[state][side].
typedef struct { const char *name; int out[2][4]; int flip[2][4]; } Law;
static Law laws[] = {
  {"mirror",  {{1,0,3,2},{3,2,1,0}}, {{1,1,1,1},{1,1,1,1}}},          // tips on every strike
  {"rotator", {{1,2,3,0},{3,0,1,2}}, {{1,1,1,1},{1,1,1,1}}},          // left, right by turns
  {"rotary",  {{2,0,0,2},{3,3,1,1}}, {{0,1,0,1},{1,0,1,0}}},          // Morita's rotary element
  {"mirrorH", {{1,0,3,2},{3,2,1,0}}, {{1,0,1,0},{1,0,1,0}}},          // tips only when struck from W or E
  {"mirrorF", {{1,0,3,2},{3,2,1,0}}, {{1,1,0,0},{1,0,0,1}}},          // tips only when struck on the west face
  {"gate",    {{2,1,0,3},{0,3,2,1}}, {{0,1,0,1},{0,1,0,1}}},
  {NULL}
};
static Law *L = &laws[0];
static int n, sides, mate[4 * MAXN];
static int8_t toP[4 * MAXN][1 << MAXN]; static uint8_t toS[4 * MAXN][1 << MAXN]; static uint8_t cost[4 * MAXN][1 << MAXN];
static int portMap[32], stateMap[32], usedPort[4 * MAXN];
static int persistent(int s) { return sname[s][0] >= '0' && sname[s][0] <= '9'; }
static int clashes(int s, int concrete) {      // would a second stored value use this stone state?
  if (!persistent(s)) return 0;
  for (int i = 0; i < nstates; i++) if (i != s && persistent(i) && stateMap[i] == concrete) return 1;
  return 0;
}
static long found; static int bestCost; static int bestMate[4 * MAXN], bestPort[32], bestState[32];

static void transfer(void) {
  for (int p = 0; p < sides; p++) if (mate[p] < 0)
    for (int s0 = 0; s0 < (1 << n); s0++) {
      int x = p, s = s0, c = 0;
      for (;;) {
        int k = x >> 2, b = (s >> k) & 1, side = x & 3;
        int out = (k << 2) | L->out[b][side];
        if (L->flip[b][side]) s ^= 1 << k;
        c++;
        if (mate[out] < 0) { toP[p][s0] = out; break; }
        x = mate[out];
        if (c > 200) { toP[p][s0] = -1; break; }   // impossible by reversibility, kept as a guard
      }
      toS[p][s0] = s; cost[p][s0] = c;
    }
}

static void solve(int i, int c) {
  if (c >= bestCost && bestCost > 0 && i < ntr) { return; }
  if (i == ntr) {
    found++;
    if (bestCost < 0 || c < bestCost) {
      bestCost = c; memcpy(bestMate, mate, sizeof mate); memcpy(bestPort, portMap, sizeof portMap); memcpy(bestState, stateMap, sizeof stateMap);
    }
    return;
  }
  Tr *t = &tr[i];
  int s0 = stateMap[t->s];
  if (s0 < 0) {
    for (int s = 0; s < (1 << n); s++) if (!clashes(t->s, s)) { stateMap[t->s] = s; solve(i, c); }
    stateMap[t->s] = -1; return;
  }
  int p = portMap[t->p];
  if (p < 0) {
    for (int q = 0; q < sides; q++) if (mate[q] < 0 && !usedPort[q]) { portMap[t->p] = q; usedPort[q] = 1; solve(i, c); usedPort[q] = 0; }
    portMap[t->p] = -1; return;
  }
  int q = toP[p][s0], s1 = toS[p][s0];
  if (q < 0) return;
  int newPort = 0, newState = 0;
  if (portMap[t->q] >= 0) { if (portMap[t->q] != q) return; }
  else { if (usedPort[q]) return; newPort = 1; }
  if (stateMap[t->t] >= 0) { if (stateMap[t->t] != s1) return; }
  else { if (clashes(t->t, s1)) return; newState = 1; }
  if (newPort) { portMap[t->q] = q; usedPort[q] = 1; }
  if (newState) stateMap[t->t] = s1;
  solve(i + 1, c + cost[p][s0]);
  if (newPort) { portMap[t->q] = -1; usedPort[q] = 0; }
  if (newState) stateMap[t->t] = -1;
}

static long nets;
static int wantExt;
static void enumerate(int k, int ext) {
  while (k < sides && mate[k] != -2) k++;
  if (k == sides) { if (ext < nports) return; nets++; transfer(); solve(0, 0); return; }
  mate[k] = -1; enumerate(k + 1, ext + 1);
  for (int j = k + 1; j < sides; j++) if (mate[j] == -2) { mate[k] = j; mate[j] = k; enumerate(k + 1, ext); mate[j] = -2; }
  mate[k] = -2;
}

int main(int argc, char **argv) {
  char *end = NULL;
  long maxn = argc > 1 ? strtol(argv[1], &end, 10) : 3;
  if ((end && *end) || maxn < 1 || maxn > MAXN) { fprintf(stderr, "maxStones must be 1..%d\n", MAXN); return 2; }
  const char *only = argc > 2 && strcmp(argv[2], "all") ? argv[2] : NULL;
  if (argc > 3) for (L = laws; L->name && strcmp(L->name, argv[3]); L++) ;
  if (!L->name) { fprintf(stderr, "unknown law %s\n", argv[3]); return 2; }
  const char *sideName = "WNES";
  for (SpecText *sp = specs; sp->name; sp++) {
    if (only && strcmp(only, sp->name)) continue;
    parse(sp->text);
    int done = 0;
    for (n = 1; n <= maxn && !done; n++) {
      sides = 4 * n; if (sides < nports) continue;
      for (int i = 0; i < sides; i++) mate[i] = -2;
      memset(usedPort, 0, sizeof usedPort); memset(portMap, -1, sizeof portMap); memset(stateMap, -1, sizeof stateMap);
      found = 0; bestCost = -1; nets = 0;
      enumerate(0, 0);
      if (found) {
        done = 1;
        printf("%-16s %d stones, strikes %d  (nets %ld)\n   wires:", sp->name, n, bestCost, nets);
        for (int i = 0; i < sides; i++) if (bestMate[i] > i) printf(" %d%c-%d%c", i >> 2, sideName[i & 3], bestMate[i] >> 2, sideName[bestMate[i] & 3]);
        printf("\n   ports:"); for (int i = 0; i < nports; i++) printf(" %s=%d%c", pname[i], bestPort[i] >> 2, sideName[bestPort[i] & 3]);
        printf("\n   states:"); for (int i = 0; i < nstates; i++) { printf(" %s=", sname[i]); for (int k = 0; k < n; k++) putchar((bestState[i] >> k) & 1 ? '\\' : '/'); }
        printf("\n"); fflush(stdout);
      } else { printf("%-16s none with %d stones (nets %ld)\n", sp->name, n, nets); fflush(stdout); }
    }
  }
  return 0;
}
