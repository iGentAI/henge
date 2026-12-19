// HENGE BEGINS
//
// A machine for Henge, for when there is no browser:
//
//   cc -O2 -o henge henge.c
//   ./henge henge.html
//
// Then write something to be worked out, such as  6 * 7  or  rev [1, 2, 3] , and the world answers.
// Lines that begin with a colon are for this program:
//
//   :picture FILE   what is to be seen now goes into a file (PPM: a line of words, and then red,
//                   green and blue of every point)
//   :wait N         let the world paint N more pictures (time only passes while it paints)
//   :click X Y      press the mouse there        :type TEXT   strike these keys
//   :key N          strike a key by its number   :size W H    let the window have this size
//   :keep FILE      write the world as it is now into a file like the one it came from
//   :clock N        let this be the time of day, in seconds since 1970
//
// So to look at a page:  go_to_thing "The law"  and then  :wait 100  and  :picture law.ppm
// And  raise_anew ()  makes a whole new world from the source as it is now, into henge-new.html: for all
// that is needed to make this file is in it.
//
// There is nothing of Henge in here: no letters, no pages, no language, no stones. All that is in
// the memory. Here is only who carries it out, and who answers the door.

#include <ctype.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

typedef uint32_t word;
typedef unsigned char byte;
static word M[1 << 24], R[16], pc;  // the memory, the registers, and where the next instruction is
static uint64_t carried_out;        // how many instructions there have been

// ---------------------------------------------------------------------------------- the machine
//
// An instruction is a word. Its upper five bits say what to do, the next four which register gets
// the result. Then come either two registers and a number of 15 bits, which is added to the second,
// or one number of 23 bits. Both numbers can be negative. Register 0 always holds 0. Addresses
// count words, and only their lower 24 bits matter. This goes on until an instruction says to halt.

static void run(void) {
  word at = pc;
  uint64_t count = 0;
  for (;;) {
    word w = M[at & 0xFFFFFF], op = w >> 27, d = w >> 23 & 15, v;
    at++; count++;
    if (op < 18) {
      word a = R[w >> 19 & 15], b = R[w >> 15 & 15] + ((w & 0x7FFF) ^ 0x4000) - 0x4000;
      switch (op) {
        case 0: v = a + b; break;
        case 1: v = a - b; break;
        case 2: v = a * b; break;
        case 3: v = (word)((int64_t)(int32_t)a * (int32_t)b >> 32); break;  // the upper half
        case 4: v = b ? a / b : 0xFFFFFFFF; break;
        case 5: v = b ? a % b : a; break;
        case 6: v = a & b; break;
        case 7: v = a | b; break;
        case 8: v = a ^ b; break;
        case 9: v = a << (b & 31); break;
        case 10: v = a >> (b & 31); break;
        case 11: v = (word)((int32_t)a >> (b & 31)); break;                 // the sign stays
        case 12: v = a == b; break;
        case 13: v = (int32_t)a < (int32_t)b; break;                        // with signs
        case 14: v = a < b; break;                                          // without
        case 15: v = M[(a + b) & 0xFFFFFF]; break;                          // load
        case 16: M[(a + b) & 0xFFFFFF] = R[d]; continue;                    // store
        default: v = at; at = a + b;                                        // go there
      }
    } else {
      word off = ((w & 0x7FFFFF) ^ 0x400000) - 0x400000;
      if (op == 18) { v = at; at += off; }                                  // call
      else if (op == 19) { if (R[d] == 0) at += off; continue; }            // if it is 0
      else if (op == 20) { if (R[d] != 0) at += off; continue; }            // if it is not
      else if (op == 21) v = off << 9;                                      // a large number
      else { pc = at; carried_out += count; return; }                       // halt
    }
    if (d) R[d] = v;
  }
}

// ---------------------------------------------------------------------------------------- texts
//
// A text in the memory is a word that tells its length, and then its characters, four to a word,
// the first in the lowest bits. Its length is four times the bits from 10 on, less bits 8 and 9.
// Characters up to 126 are those of ASCII; from 128 on they are these:

static const char signs[] = "∀∃λ¬∧∨⇒⇔⊢≤≥≠→←↑↓×·…—–‘’“”•°²³ⁿ₀₁₂αβγδεπστφψωΣΠ∈∉⊆∪∩∅ℕ∞√±÷⟨⟩⟦⟧▸▾◦✓✗é⊕≡∘ℤ𝔹↺↻⟲◆◇○●□■△▽§†½¼θμρΩΔ∂∫≈⊥⊤";

// how many bytes the sign takes that begins here (in UTF-8)
static int bytes_of(const char *s) { byte c = *s; return c < 0x80 ? 1 : c < 0xE0 ? 2 : c < 0xF0 ? 3 : 4; }

static void print_text(word p) {
  p &= 0xFFFFFF;
  word n = (M[p] >> 10) * 4 - (M[p] >> 8 & 3);
  for (word i = 0; i < n; i++) {
    int c = M[p + 1 + i / 4] >> i % 4 * 8 & 255;
    const char *s = signs;
    if (c < 128) { putchar(c); continue; }
    for (; c > 128 && *s; c--) s += bytes_of(s);
    fwrite(s, 1, *s ? bytes_of(s) : 0, stdout);
  }
  putchar('\n');
}

// The same the other way. What is said to the world stands at this address.
enum { SAID = 0xDFF000 };

static int put_text(const char *s) {
  word n = 0;
  for (; *s; s += bytes_of(s), n++) {
    word c = (byte)*s;
    if (c >= 128) {
      const char *t = signs;
      for (c = 128; *t && strncmp(t, s, bytes_of(s)); c++) t += bytes_of(t);
      if (!*t) return 0;                                                    // it has no such sign
    }
    if (n == 16000) return 0;
    if (n % 4 == 0) M[SAID + 1 + n / 4] = 0;
    M[SAID + 1 + n / 4] |= c << n % 4 * 8;
  }
  M[SAID] = (n + 3) / 4 << 10 | (3 - (n + 3) % 4) << 8 | 252;
  return 1;
}

// ------------------------------------------------------------------------------------- the door
//
// When the machine halts it wants something. What that is stands in word 64, and more about it in
// the words after that. It is answered by writing into the memory, and goes on:
//
//   1, 2   A picture is ready: from 0xE00000 on, row by row, a word for each point, with red in the
//          lowest eight bits, then green, then blue. With 1 it wants to paint the next one soon,
//          with 2 only when something has happened. It is told the size of the window (words 70 and
//          71), how large things should be (72: 256 is as usual), the time since the beginning in
//          thousandths of a second (73), the clock in seconds since 1970 (74), how many minutes the
//          local time is ahead of that (75), how many events there were (80), and from word 128 on
//          these events, four words for each:
//            1 x y .   the mouse has moved there
//            2 x y k   it was pressed there, by which button: 0 left, 2 right
//            3 x y .   it was let go there
//            4 x y n   its wheel was turned by so much
//            5 k c h   a key was struck: its number (letters by their capitals, 13 Enter, 27 Escape,
//                      37 to 40 the arrows, 8 and 46 to erase), its character or 0, and what was
//                      held with it: 1 Shift, 2 Control, 4 Alt
//            6 k . h   it was let go
//            7 . . .   the window has another size
//            9 p . .   a text was said, which stands at p; the world answers with 12
//           11 p . .   a text is put in at once, where one is writing
//   3      The code from [65] to [66] is another now. (That matters only to those who have made a
//          faster form of it.)
//   4      A sound: from [65] on there are [66] numbers from -32768 to 32767, [67] for a second.
//   5      Something went wrong, and here it ends. [65]: why, as a text
//   10     The world should be kept as it is now; or, if [65] is 1, the one that was raised last.
//   11     A text that somebody wants to have copied, 12 the answer to what was said, 13 a remark in
//          passing. [65]: the text
//   17     A copy of this machine, memory and all, should do something: with 0 in register 1 and [66] in
//          register 14 it goes on at [65]. The answer, in 65: is that possible? A copy says with 20
//          that it has found something, the [66] words from [65] on; with 15 that the [67] words from
//          [66] on should be kept by the name [65]; and with 23 that a new world should be raised from
//          the [66] words from [65] on. They are the beginning of its memory, all else is 0, and it
//          begins at 0. It may ask with 14 for what was kept by the name [65]: if [67] is 0, how many
//          words that are (the answer is in 65), otherwise for them, at [66]. When it has painted seven
//          pictures, it is ready.
//   18     How is the copy? The answer, in 65: 0 at work, 1 done, 2 it came to nothing, 3 there is none;
//          in 66 how many words it has found.   19 These are wanted at [65].
//
// Others ask about the past. For that one has to note all that was ever written into the memory, and
// when; then another machine can live through it again. It goes without: if these are answered by 0,
// this world does not know what was.

static word wide = 1280, high = 800, milliseconds, fixed_clock;
static void keep(const char *name);
static void send_copy(word entry, word stack);
static word copy_is = 3, *found, found_count;

// what is told at every picture
static void tell(word w, word h, word ms, word clock) { M[70] = w; M[71] = h; M[72] = 256; M[73] = ms; M[74] = clock; M[75] = M[80] = 0; }

// answer, with at most one event, and let the machine go on until the next picture is ready
static word next_picture(word kind, word a, word b, word c) {
  milliseconds += 16;
  tell(wide, high, milliseconds, fixed_clock ? fixed_clock : (word)time(0));
  if (kind) { M[80] = 1; M[128] = kind; M[129] = a; M[130] = b; M[131] = c; }
  for (;;) {
    run();
    switch (M[64]) {
      case 1: case 2: return M[64];
      case 5: printf("it has stopped: "); print_text(M[65]); exit(1);
      case 10: if (M[65] == 1) printf("it is kept as henge-new.html\n"); else keep("henge-kept.html"); break;
      case 11: case 12: case 13: print_text(M[65]); break;
      case 7: case 8: case 14: memset(M + 65, 0, 5 * sizeof(word)); break;
      case 17: send_copy(M[65], M[66]); M[65] = 1; break;                   // (it does its work while this one waits)
      case 18: M[65] = copy_is; M[66] = found_count; M[67] = 0; break;
      case 19: memcpy(M + (M[65] & 0xFFFFFF), found, found_count * sizeof(word)); copy_is = 3; break;
    }
  }
}

static void write_picture(const char *name) {
  FILE *f = fopen(name, "wb");
  if (!f) { printf("%s cannot be written\n", name); return; }
  fprintf(f, "P6 %u %u 255\n", wide, high);
  for (word *p = M + 0xE00000, *end = p + wide * high; p < end; p++) { putc(*p & 255, f); putc(*p >> 8 & 255, f); putc(*p >> 16 & 255, f); }
  fclose(f);
}

// ------------------------------------------------------------------------------------- the file
//
// In the file the memory is a long row of letters, digits, + and /, in the part that is called image.
// Each of them stands for six bits, so that four make three bytes (this is called base64). These bytes
// are packed by a method called deflate, which is described in RFC 1951: what was there before is not
// written again but only pointed at, and what is frequent takes fewer bits. Unpacked, it is a row of
// words, the lowest byte of each first: how many pages there are, and then for each page its number
// and its 1024 words. On all other pages there are only zeros. The registers, and where the next
// instruction is, stand in the part that is called state. (This remark stands in the file before both
// of them. So the marks by which they are found must not be written here as they are written there.)

static char *file_text;
static const char digits[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
static const byte *in;                                                      // what is being unpacked
static int in_bit;

static int bits(int n) {
  int v = 0;
  for (int i = 0; i < n; i++) {
    v |= (*in >> in_bit & 1) << i;
    if (++in_bit == 8) { in_bit = 0; in++; }
  }
  return v;
}

// A code in which frequent symbols are short: how many there are of each length, and all in order.
typedef struct { int count[16], symbol[320]; } Code;

static void make_code(Code *h, const byte *length, int n) {
  int at[16] = {0};
  memset(h->count, 0, sizeof h->count);
  for (int i = 0; i < n; i++) if (length[i]) h->count[length[i]]++;
  for (int k = 1; k < 16; k++) at[k] = at[k - 1] + h->count[k - 1];
  for (int i = 0; i < n; i++) if (length[i]) h->symbol[at[length[i]]++] = i;
}

static int symbol(const Code *h) {
  int code = 0, first = 0, index = 0;
  for (int k = 1; k < 16; k++) {
    code |= bits(1);
    if (code - first < h->count[k]) return h->symbol[index + code - first];
    index += h->count[k]; first = (first + h->count[k]) * 2; code *= 2;
  }
  printf("the image is damaged\n");
  exit(1);
}

static void unpack(byte *out) {
  for (int last = 0; !last;) {
    static const byte order[] = {16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15};
    byte length[320] = {0};
    int many = 288, far = 30, kind;
    Code c, d;
    last = bits(1); kind = bits(2);
    if (kind == 0) {                                                        // as it is, not packed
      if (in_bit) { in_bit = 0; in++; }
      int n = in[0] | in[1] << 8;
      memcpy(out, in + 4, n); in += 4 + n; out += n;
      continue;
    }
    if (kind == 1) for (int i = 0; i < 318; i++) length[i] = i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : i < 288 ? 8 : 5;
    else {                                                                  // first the codes, in a code of their own
      many = bits(5) + 257; far = bits(5) + 1;
      for (int i = 0, k = bits(4) + 4; i < k; i++) length[order[i]] = bits(3);
      make_code(&c, length, 19);
      for (int i = 0; i < many + far;) {
        int s = symbol(&c), what = s < 16 ? s : s == 16 ? length[i - 1] : 0;
        int times = s < 16 ? 1 : s == 16 ? 3 + bits(2) : s == 17 ? 3 + bits(3) : 11 + bits(7);
        for (; times > 0; times--) length[i++] = what;
      }
    }
    make_code(&c, length, many); make_code(&d, length + many, far);
    for (int s; (s = symbol(&c)) != 256;) {
      if (s < 256) { *out++ = s; continue; }
      int k = s - 257, more = k < 8 || k == 28 ? 0 : k / 4 - 1;             // so many bytes ...
      int n = k < 8 ? 3 + k : k == 28 ? 258 : 3 + ((4 + k % 4) << more);
      n += bits(more); k = symbol(&d); more = k < 4 ? 0 : k / 2 - 1;        // ... from so far back
      int back = k < 4 ? 1 + k : 1 + ((2 + k % 2) << more);
      back += bits(more);
      for (; n > 0; n--, out++) *out = out[-back];
    }
  }
}

// where the text of a part of the file begins
static char *part(const char *mark) {
  char *s = strstr(file_text, mark);
  if (!s || !(s = strchr(s, '>'))) { printf("this is no Henge\n"); exit(1); }
  return s + 1;
}

static word word_at(const byte *p) { return p[0] | p[1] << 8 | p[2] << 16 | (word)p[3] << 24; }

static void load(const char *name) {
  FILE *f = fopen(name, "rb");
  if (!f) { printf("there is no %s\n", name); exit(1); }
  fseek(f, 0, SEEK_END);
  size_t size = ftell(f);
  rewind(f);
  file_text = calloc(size + 1, 1);
  byte *packed = calloc(size + 8, 1), *p = packed, *pages = malloc(sizeof M + (1 << 20));
  if (!file_text || !packed || !pages || fread(file_text, 1, size, f) != size) { printf("%s cannot be read\n", name); exit(1); }
  fclose(f);
  word held = 0;
  int n = 0;
  for (char *s = part("id=\"image\""); *s != '<'; s++) {
    const char *k = strchr(digits, *s);
    if (!k) continue;
    held = held << 6 | (word)(k - digits); n += 6;
    if (n >= 8) { n -= 8; *p++ = held >> n; }
  }
  in = packed;
  unpack(pages);
  p = pages + 4;
  for (word k = word_at(pages); k > 0; k--) {
    word at = word_at(p) * 1024;
    p += 4;
    for (int i = 0; i < 1024; i++, p += 4) M[at + i] = word_at(p);
  }
  free(packed); free(pages);
  char *s = strchr(part("id=\"state\""), '[');
  for (int i = 0; i < 16; i++) R[i] = (word)strtol(s + 1, &s, 10);
  pc = (word)strtol(strstr(s, "\"pc\":") + 5, &s, 10);
  carried_out = strtoull(strstr(s, "\"icount\":") + 9, 0, 10);
}

// The file once more, with the memory as it is now. Nothing is packed this time: deflate allows that,
// if each piece says how long it is. (The picture need not be kept, nor what lies before it from
// 0xD80000 on: both are made afresh each time.)

static FILE *out;
static word held_bits, held_count;

static void keep_byte(word c) {
  held_bits = held_bits << 8 | (c & 255); held_count += 8;
  while (held_count >= 6) { held_count -= 6; putc(digits[held_bits >> held_count & 63], out); }
}

static void keep_piece(int last, const word *w, word n) {
  keep_byte(last); keep_byte(4 * n); keep_byte(4 * n >> 8); keep_byte(~(4 * n)); keep_byte(~(4 * n) >> 8);
  for (; n > 0; n--, w++) for (int i = 0; i < 32; i += 8) keep_byte(*w >> i);
}

static void keep(const char *name) {
  static const word nothing[1024];
  char *state = part("id=\"state\""), *image = part("id=\"image\""), *rest = strchr(image, '<');
  word count = 0, pages = 0xD80000 / 1024;
  if (!(out = fopen(name, "wb"))) { printf("%s cannot be written\n", name); return; }
  fwrite(file_text, 1, state - file_text, out);
  for (int i = 0; i < 16; i++) fprintf(out, "%s%ld", i ? "," : "{\"registers\":[", (long)(int32_t)R[i]);
  fprintf(out, "],\"pc\":%lu,\"icount\":%llu,\"warm\":[]}", (unsigned long)pc, (unsigned long long)carried_out);
  state = strchr(state, '<');
  fwrite(state, 1, image - state, out);
  for (word p = 0; p < pages; p++) count += memcmp(M + p * 1024, nothing, sizeof nothing) != 0;
  held_count = 0;
  keep_piece(0, &count, 1);
  for (word p = 0; p < pages; p++) if (memcmp(M + p * 1024, nothing, sizeof nothing)) {
    putc('\n', out);
    keep_piece(0, &p, 1); keep_piece(0, M + p * 1024, 1024);
  }
  keep_piece(1, nothing, 0);
  while (held_count) keep_byte(0);                                          // up to the end of a group of four
  fwrite(rest, 1, strlen(rest), out);
  fclose(out);
  printf("kept as %s\n", name);
}

// ----------------------------------------------------------------------------------- copies

// what is kept by a name
static struct { word *name, *words, count; } things[16];
static int thing_count;

static word *words_from(word a, word n) {
  word *w = malloc((n + 1) * sizeof(word));
  if (!w) { printf("there is not enough memory\n"); exit(1); }
  memcpy(w, M + (a & 0xFFFFFF), n * sizeof(word));
  return w;
}

// the number of the thing whose name is the text at a, or of the next one
static int thing_called(word a) {
  word *name = M + (a & 0xFFFFFF);
  int i = 0;
  while (i < thing_count && (things[i].name[0] != *name || memcmp(things[i].name, name, ((*name >> 10) + 1) * sizeof(word)))) i++;
  return i;
}

static void has_found(word *words, word count) { free(found); found = words; found_count = count; copy_is = 1; }

static void send_copy(word entry, word stack) {
  static word aside[1 << 24];
  word registers[16], place = pc;
  uint64_t count = carried_out;
  int pictures = -1, i;                                                     // how many pictures a new world has painted, if there is one
  long halts = 0;
  memcpy(aside, M, sizeof M); memcpy(registers, R, sizeof R);
  R[1] = 0; R[14] = stack; pc = entry; copy_is = 0;
  while (copy_is == 0) {
    run();
    if (++halts > 1000000) { copy_is = 2; break; }                          // it does not know any more how to tell
    word a = M[65], b = M[66], c = M[67], *w;
    switch (M[64]) {
      case 13: if (pictures >= 0) print_text(a); break;
      case 14:
        i = thing_called(a);
        if (i == thing_count) M[65] = 0;                                    // nothing was kept by this name
        else if (c) memcpy(M + (b & 0xFFFFFF), things[i].words, things[i].count * sizeof(word));
        else M[65] = things[i].count;
        break;
      case 15:
        if ((i = thing_called(a)) == 16) break;
        if (i == thing_count) thing_count++; else { free(things[i].name); free(things[i].words); }
        things[i].name = words_from(a, (M[a & 0xFFFFFF] >> 10) + 1); things[i].words = words_from(b, c); things[i].count = c;
        break;
      case 20: has_found(words_from(a, b), b); break;
      case 23:
        w = words_from(a, b);
        memset(M, 0, sizeof M); memset(R, 0, sizeof R);
        memcpy(M, w, b * sizeof(word)); free(w);
        pc = 0; carried_out = 0; pictures = 0;
        tell(1280, 800, 0, 1797000000);
        break;
      case 1: case 2:
        if (pictures < 0) copy_is = 2;
        else if (++pictures < 7) tell(1280, 800, 16 * pictures, 1797000000);
        else {
          keep("henge-new.html");
          M[0] = 1; M[1] = carried_out / 1000000;                           // (nobody needs this memory any more)
          has_found(words_from(0, 2), 2);
        }
        break;
      case 5:
        if (pictures < 0) { copy_is = 2; break; }
        a &= 0xFFFFFF; c = (M[a] >> 10) * 4 - (M[a] >> 8 & 3); w = words_from(0, c + 1); w[0] = 0;
        for (b = 0; b < c; b++) w[b + 1] = M[a + 1 + b / 4] >> b % 4 * 8 & 255;
        has_found(w, c + 1);
    }
  }
  memcpy(M, aside, sizeof M); memcpy(R, registers, sizeof R);
  pc = place; carried_out = count;
}

// --------------------------------------------------------------------------------- and somebody

int main(int count, char **names) {
  static char line[70000], name[1000];
  unsigned a, b;
  if (count < 2) { printf("which file?  ./henge henge.html\n"); return 1; }
  load(names[1]);
  next_picture(7, 0, 0, 0);
  while (printf("> "), fflush(stdout), fgets(line, sizeof line, stdin)) {
    line[strcspn(line, "\r\n")] = 0;
    if (sscanf(line, ":picture %999s", name) == 1) write_picture(name);
    else if (sscanf(line, ":keep %999s", name) == 1) keep(name);
    else if (sscanf(line, ":wait %u", &a) == 1) for (; a > 0; a--) next_picture(0, 0, 0, 0);
    else if (sscanf(line, ":clock %u", &a) == 1) fixed_clock = a;
    else if (sscanf(line, ":key %u", &a) == 1) next_picture(5, a, 0, 0);
    else if (sscanf(line, ":click %u %u", &a, &b) == 2) { next_picture(1, a, b, 0); next_picture(2, a, b, 0); next_picture(3, a, b, 0); }
    else if (sscanf(line, ":size %u %u", &a, &b) == 2 && a > 0 && b > 0 && a <= 0x200000 / b) { wide = a; high = b; next_picture(7, 0, 0, 0); }
    else if (!strncmp(line, ":type ", 6)) for (char *s = line + 6; *s; s++) next_picture(5, isalnum((byte)*s) ? toupper((byte)*s) : 0, (byte)*s, 0);
    else if (*line == ':') printf("this is not known here; see the beginning of the program\n");
    else if (*line && put_text(line)) next_picture(9, SAID | 0x80000000, 0, 0);
    else if (*line) printf("this is too long, or has a sign that is not known here\n");
  }
  return 0;
}

// HENGE ENDS
