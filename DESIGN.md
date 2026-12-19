# Henge - design

> A computer that can answer *why*, all the way down.

One offline HTML file containing a complete, vertically integrated computing world. Every
layer was designed around one property: **every `why?` has an answer**, and the chain of
answers ends in the text of the source, in something that came from outside, in a
three-sentence law of physics, or in the two axioms of a logic.

No AI models anywhere in the artefact. No third-party code. No network.

## Layers (bottom to top)

| Layer | Chapters | What it is |
|---|---|---|
| The law | 20, 37-quarry | Light and stones on a square lattice; reversible; one line of the source |
| The quarry | 37-quarrying, `quarry/*.c` | Minimal elements, found by exhaustive search, for this law and for others |
| Small henges | 37-small | Programs of one line, laid in stone while one waits |
| The henge | 20-26 | A complete computer of stones worked by one photon, placed and wired on the lattice |
| Other worlds | 58 | The same computer under another law |
| Bluestone | 19, `host/machine.js` | The instruction set: defined once in Sarsen, once in JavaScript, once in C, and translated to WebAssembly |
| Sarsen | 00-08 | Typed functional language; runtime, compiler; self-hosted |
| The plain | 10-16, 29-sound, 62 | Ink, letters, the zoomable plain, living code, pages, editing, finding, sound, names for what is far away |
| Why, what if, how much | 27-29, `host/past.js` | Exact replay, causal questions, the anatomy of a frame, code beside its text, going back, supposing |
| Lintel | 30-36, 44 | Proof kernel, logic, tactics, theorems, the why of a theorem, proving by hand |
| The large proof | 45-55 | That the stones carry out every program: read from the plan, shown as an avenue |
| Programs | 56 | That compiled code does what its text says; Euclid's algorithm, by light |
| Standing | 57 | What is made again when a definition is changed: values, pages, theorems |
| Copies, letters | 59, 60, `host/copy.js` | Another machine like this one, for a while; and what one can send to another Henge |
| Raising | 61 | A new world from this source, by this world itself |
| The book | 38-43, 90 | The sky, the gallery, pages and the walk, checks that run inside, where everything stands |

The large proof is made anew each time the world is built, and can be made again inside.

The host (JavaScript) is: an interpreter for Bluestone, a translator into WebAssembly, a
canvas, an event queue, the past, and threads for copies. There is a second host, in C (see
*Without a browser*).

## The law

Infinite square lattice. A cell may hold a stone. Light is photons, each with a heading.

1. Light moves straight ahead, one cell each tick, and light does not touch light.
2. A stone turns the light that strikes it a quarter turn: a sunwise stone to the right, a
   widdershins stone to the left.
3. A balanced stone turns light sunwise and widdershins by turns.

Sides of a stone: 0 W, 1 N, 2 E, 3 S. State 0 (widdershins next): enter side x, leave by
x+1 mod 4. State 1 (sunwise next): leave by x-1 mod 4. Then the state flips. So light that
comes back by the side it left is turned to where it came from, and the stone is as it was
(theorem `law_runs_back`). A stone that always turns light the same way would have to turn
returning light the other way: the law run backwards is the same law with the fixed stones
exchanged for their mirror images. Information cannot be destroyed, only sent away.
`light_goes_back` says that of any number of stones; in the henge and on the first page one
can do it (`shine_back`, `tick_back`), as long as the sky remembers by which exit each photon
left.

A circuit is a set of balanced stones and a partial injection from ways out to ways in.
`finish` in Circuits refuses anything else: a way in that is led to from two places cannot
exist in this world.

The law is one line of the source, `the_law` in Circuits. The light on the small grounds, in
the small circuits and in the great circle goes by it. The logic does not state it once more:
`turn_defs` in Certainty tries that line, for both states and all four sides, and takes what it
does for the meaning of `turn`. So the law can be changed in one place, and light, computer and
proofs all follow (see *Changing the running world*).

Why this law and not mirrors? In a world of mirrors every wire is two-way, and exhaustive
search (`quarry/quarry.c`) found no network of up to 4 balanced mirrors (9,044,611
networks) that can both store a bit and be read. With turning stones 2 suffice
(`quarry/quarry2.c`).

## The quarry, and other worlds

The great circle is laid from six elements of one or two stones. `37-quarrying.sn` finds them
inside the world: a *wish* says what light should do (`p 0 > a 0, p 1 > b 0, ...`), and the
search goes through all networks, the smallest first, laying a road only when light comes to a
way out that has none. It takes any law. Of the sixteen laws that treat all sides of a stone
alike (a stone sends light on by *a* sides, then by *b*), all six can be had with two stones only
if *a* and *b* are opposite: the law of this world and its like, and that of *doors*, where a
stone lets light pass and sends it back by turns.

`go_to_world` writes the other law and the elements found into the source, as a visitor would.
All the rest follows: the plan is drawn with the new elements, the circle is laid on a ground
surveyed for it, and what is proved about light is proved again. In the world of doors `gcd 1071
462` takes the same 185 days. Two theorems fall there, `law_runs_back` and `light_goes_back`:
light sent back undoes its work only if all stones are turned over before and after. That is
proved as well, for every law under which one stone does it (`light_goes_back_turned`).

## The stone computer

One photon at a time. Its position is the control state, the stones are the data.

* **Cell**: one stone exchanges the bit in hand (which of two rails light is on) with its own.
* **Circle** (register): 31 cells closed through a hand bit.
* **Necklace** (loop): a chain whose 1 travels one stone further each time round.
* **Ask / meet**: a place that asks a bit, and one that joins the two ways again by asking
  it once more. A bit asked in k places is kept in k copies.
* **Gate**: lets two places share one part and returns light to the right one.
* **Days**: every day a new photon does one instruction (one step of a long one).
* **Dawn**: trains of light carry yesterday's scraps away, a bit a photon.

4,156 balanced stones, 15,315 wires, 56,514 bends on 1800 x 1800 cells. Surveyed by
annealing, wired by negotiated routing. Then the wires are forgotten and light is sent
along every one of them by the law alone (`test/ground.test.mjs`, and `check_roads` inside).

`Outside` (Days) is whatever answers for a word of memory. A *dream* (25) is the machine's
own memory with writes kept apart: the stones can carry out any compiled expression.

A program for light is a list of acts (`Flip`, `If`, `Copy`, `Times`). The great circle is one of
some two hundred lines, `build_henge`; `37-small.sn` lays those of one line on a page, by the same
functions, and first tries them for all that their bits may be.

## Bluestone

16 registers of 32 bits (r0 = 0), pc, 2^24 words of memory, word addressed, low 24 bits.

    31..27 op | 26..23 rd | 22..19 ra | 18..15 rb | 14..0 imm (signed)     form 1
    31..27 op | 26..23 rd | 22..0 off (signed)                             form 2

Form 1: A = R[ra], B = R[rb] + imm. 0 ADD 1 SUB 2 MUL 3 MULH 4 DIV 5 REM (unsigned) 6 AND
7 OR 8 XOR 9 SHL 10 SHR 11 SAR 12 EQ 13 LT 14 LTU 15 LD 16 ST 17 JR. Form 2: 18 JAL 19 BZ
20 BNZ 21 LUI 22 HALT 31 MARK (never executed; precedes each function entry).

## Memory

See `src/00-runtime.sn`. Small blocks from 0x100000, large ones (at multiples of 512) from
0x700000, notes on what may stay at 0xC00000, stacks from 0xC58000, marks at 0xD00000, scratch at
0xD80000, picture at 0xE00000.

The collector never moves anything: an address names the same thing for its whole life,
which is what makes the past legible. The price is holes, so three kinds of request are
kept apart: small blocks are made in whatever hole comes next; middling ones (more than 64
words) are looked for ahead of that sweep, so that they do not waste the small holes; and
if there is no place for them, they are lent one among the large blocks.

Most of what is alive in a finished world lives as long as the world. `let_stay` writes down
what that is; from then on a collection follows only those old blocks that can be changed (the
compiler marks them), and takes a tenth of the time. If there is ever no room, all is looked at
afresh.

There are two stacks, the second for background work, which pauses after so many words have
been handed out (`work_awhile`, `spend`). A function that may call itself again looks first
whether there is stack left; if not, it fails like anything else can fail. Code is never
given back; when there is no more room for it, that is said.

## The Door

The machine halts with a request in word 64; the world answers by writing memory. The requests
that a host must know, and the events, are described in `host/henge.c`. In full: 1 frame, 2 wait,
3 code changed in [65, 66), 4 sound, 5 stopped, 7 picture of a moment (if negative, of a
supposition), 8 look into the recording, 9 return to a moment (-1: let the supposition be so),
10 save, 11 copy a text, 12 reply, 13 note, 14 recall, 15 keep (both for the builder), 16 the
place for the address of the page, 17 to 22 copies of the machine: 17 send one off (entry, stack),
18 how is it, 19 take what it found, 22 let it go, and by the copy itself 20 found, 21 so far, 23 raise
a new world from this first image.
Answers: 70 width, 71 height, 72 scale, 73 ms, 74 clock, 75 zone, 80 number of events, at 128 +
4k: kind, a, b, c. Word 76 is said by the machine: 1 while somebody can write. A text from outside
lies at 0xDFF000 (event 9: said, 11: put in).

**Every word the world writes goes through `Past.write`.** Code that is replaced must be
announced (3) before anything can run it.

If the machine has not asked for anything for four seconds, the page offers to give up:
the machine goes back to the moment before it was last answered, and is told so. What fails in one
thing on the plain does not touch the others. But if something fails that every picture needs, such as
`advance_flight`, the world stops (5) with its reason; the page says so, and leads back to before the
last change of a definition (`giveUp` in `host/door.js`).

On a device without keys a field that nobody sees takes the focus while somebody can write, and
whatever changes in it is told to the machine as keys (`field` in `host/door.js`).

The address of the page names the place one went to; `#The law`, `#def:rev`, `#theorem:rev_rev`,
`#code:euclid` lead there, and `#letter:...` opens a letter.

## The past

`host/past.js`. Between halts the machine is deterministic, so the tape of what was written
is its whole history. *Marks* (pages that differ from the image) make it quick to reach.
A second machine lives moments again. One frame can be *recorded*: each instruction's
address and value, each store's old and new word. Questions (request 8): 0 record the next
frame, 1 what is recorded, 2 a step, 3 who set a register, 4 who stored, 5 a word then,
6 look back for a change, 7 record moment k, 8 about moment k, 9 last step within a range,
10-11 suppose, 12 the last thing done before a moment, 13-14 the tree of calls, 15 live a
frame in both bodies, 16-17 live everything again and compare, 18 how often each instruction
of a piece of code was carried out.

The second machine translates code as the first does. So it must never meet other code in a place
where it has translated some, nor go on from a state that never was. Three rules see to that: each
moment has the number of the code there was then (`code`), and no number is used twice; whenever one
goes back for good, or tells another story, all translations are forgotten (`afresh`); and a frame is
recorded only when it is over. `test/past.test.mjs` has a case for each.

## Why, what if, how much

* `27-why.sn`. A *scene* is one recorded instruction as source: what it did, under which
  conditions (from the tree of the source), with which variables (from places the compiler
  notes), asked for by whom (from the stack). Values are traced through moves, spills and
  closures; single bytes also through masks and shifts, so that a letter in the window is
  followed through every text it stood in, down to the key that was struck. *The whole story*
  asks on by itself, helped by remarks of the form `-- why: name` in the source.
* `29-suppose.sn`. History is lived again with one event left out, or with something said
  that was not, and all later answers of the world as they were. The test compares every
  word of memory with a world in which it really went that way.
* `28-anatomy.sn`. The calls of a recorded frame as bars, from ten million instructions down
  to one. The tree comes from the trace, the callers in Why from the stack; the test
  requires that both agree.
* `29-code.sn`. What the compiler made of a definition, beside its text: each instruction in the
  words of the source, with how often it was carried out in the moment before; a click leads to
  when that was last, and why.

## Changing the running world

`change_all` is a transaction, for one definition or many that need each other. Everything that
could be affected is checked before anything is installed; whatever copied the old definition, or
would copy the new one, is compiled again; and all plain values that depend on it are computed
again. If any of that fails, nothing has happened. So the code is at all times exactly what a
fresh compilation of the present source would give; `check_compiler` tests that, the visitor's
changes included.

Then `57-standing.sn` sees to the rest:

* *What is kept* although it was made with something that may change is made again: letters,
  the colours of code, pages (with what lives on them left as it is), notes, small henges.
* *Theorems* speak of the functions, elements and code that are in use. Which values of the proof
  chapters are touched follows from what definitions mention, and from which text was read while
  which value was made (`read_by`). They are made again in order, in the background. What comes
  out as it was before touches nobody else. A statement that was proved before in exactly these
  words needs no new proof. What cannot be proved any more has *fallen*, and so has all that rests
  on it; `lintel_fell` says why. What is set right stands again.
* *The great circle* is laid again when its plan or its surveyor has become another.

The compiler can be changed like all else. But the next change is put in place by the compiler as it is
then: a spoilt one could not be set right by writing the old text again. So whatever the compiler needs
(some 420 definitions) is tried in a copy of the world first. There the changed compiler has to make
itself, what comes of that has to make itself once more, both times the same has to come out, changes have
to be seen still by whoever carries out the code, and one has to be able to take the change back
(`change_with_care` in `59-copies.sn`). That takes five seconds or so. Letters are treated in the same way.

With `the_law` spoilt, some 140 of 580 theorems fall, the heel stone among them, and what is
left speaks of numbers, lists and words (`test/follow.test.mjs`).

## Copies, and letters

`59-copies.sn`, `host/copy.js`. The machine can be copied as it stands: 64 MB, in a thread of its
own. The copy does one thing and returns an array of words; that comes in by the Door and is on the
tape, so the past of this world is exact without the copy (`test/copies.test.mjs` lives it all
again without any). Uses: long questions; trying a change before it is made, with all that would fall,
or whether the compiler can still make itself; surveying a ground for another plan, for which a full
world has no room; and raising a new world. The last two first forget everything that they do not need
(`keep_only`).

`60-sending.sn`. A letter says in plain text what is not as it was: definitions changed and added,
and pages. Reading one is a transaction as well. It can stand in the address of the page.

## Raising

A world is raised in two steps. A *first image* holds chapters 00 to 08 as code and the text of all
chapters; it can do nothing but compile. It compiles everything, hands over to what it has made, and
that lays out the plain. The builder makes the first image with a translator from Sarsen to JavaScript
(`boot/`), since somebody has to begin. But `61-raising.sn` can do it as well: the compiler writes the
memory of another machine into an array (`memory_at`), in a copy that has first forgotten all else, and
the host starts a machine with that (`Young` in `host/copy.js`, which the builder uses too).

If nothing was changed, the result is the world of the finished file: the same first image as the
translator makes, and after 57 thousand million instructions the same 14 million words, registers and
count (`test/raising.test.mjs`). The host in C can do it too (`test/elsewhere.test.mjs`): so the file and
a C compiler are enough to make the file. With another source, the compiler's included, it is another
world. Theorems that had fallen lie there as well; but nothing can rest there on what was proved here
before they fell.

## Lintel

`src/30-lintel.sn` is all that must be believed. Church's functions with types; `Bool` is
an ordinary shape with two makers; connectives are defined by cases. Axioms: truth, eta.
Ten rules, definition, shapes, induction, recursion. Theorems about programs are about
their text as it stands in the source (`from_source`). Elements are read from the strings
the mechanism is laid from; the adder's column is the microprogram, executed symbolically.

The kernel lets nothing be defined twice. But definitions of this world can be changed. So
Notation keeps for every word what it has meant (`give_sense`): a word that gets another meaning
gets another name in the kernel, `rev`, then `rev·2`; and an old meaning that comes back gets its
old name back. Older names are written with their number. The kernel knows nothing of this.

`44-proving.sn` lets a visitor prove by hand: it offers the moves that would change the
goal, and what is proved can be set up as a stone and used.

## The large proof

`henge_runs` (53): *under `henge w z o` and `beyond w z o`, from any night, for every n: if n
instructions, none of which halts, lead by the instruction set from P, registers and memory
to others, then so many days of light lead from the one night to the other.*

| | |
|---|---|
| 45 Walking | Light among any number of stones: elements, chains that flip a bit, calls through gates, necklaces, circles, trees of forks; light sent back |
| 46 Reading | `the_plan` becomes one statement about wires (`henge`), every stone gets a name of its own, and light is followed through every named part |
| 47 Meaning, 48 Working | From bits to words: what each part does to circles, flags and memories |
| 49 A day, 50 Dawn, 51 The month | One photon from the heel stone to the sky, for each operation; the trains of dawn; 33 days of multiplying or dividing |
| 52 In numbers | Sum, difference, product (signed, two words), quotient and remainder as numbers |
| 53 Always | Halting; every instruction; every program |
| 54 The avenue | All of it on the plain, with what rests on what |
| 55 One page | The logic's instruction set worked out by its definitions, to compare it with `19-mirror.sn` |

`henge` is the plan's wires and the number of copies of each bit. `beyond` says that the lanes
and the serial word outside behave as a memory. A night is P, registers and memory as given,
no light anywhere, and any scraps. *Proofs are not kept*: every build makes them all again.

## Programs

`56-programs.sn` reads a function's code from the memory, instruction by instruction, with the
registers unknown, and compares what it leaves in register 1 with the meaning of the text.
`code_is_right name` gives a theorem (`gives u start [a, b] (f a b)`), or says what is beyond it,
or that it could not be shown. In reach: functions of words and truth values that compare,
compute and choose, use others that were copied into them, and call themselves at their end.
Out of reach: calls, the stack, making and changing things, loops within a function. For a
function that begins again the theorem is about results that exist: *if the text comes to r
within n rounds, the code gives r*. That Euclid's always comes to one is `euclid_ends`.

`euclid_by_light`: with the code of `euclid` in the memory and any two words in registers 1 and
2, days of light lead to a night with a word in register 1 that is divided by exactly those
numbers that divide both.

## What is proved, what is tested, what is taken for granted

* **Proved in Lintel**, from two axioms: the law, and that light sent back undoes what it did;
  each element for all states; what every part of
  the plan does; `henge_runs`; sums, products and quotients in numbers; facts about functions of
  the prelude; `euclid_by_light`; and, on request, the code of small functions.
* **Taken for granted by these proofs**: that the roads lead where the plan has them; that what
  lies outside answers as a memory; that `henge` was written down rightly from the plan (it is
  checked that no two stones share a name); and the kernel, which is compiled by the compiler and
  run by the browser. `cast`, `peek` and `poke` can break any abstraction, that of theorems too.
* **Tested exhaustively**: every one of the 15,315 roads, by light that follows the law alone; the
  quarry's findings under eight laws, against a search written apart from it.
* **Tested from outside**: the translator against the interpreter (67 million instructions of
  random programs); the host in C against that of the browser, every word of memory; a world that was
  raised by a world against the one that was built; light against the definition of the instruction set
  (440 instructions over 3,000 days), and 750 of those days sent back; small henges made by chance
  against what their programs say; every step of the kernel,
  more than 1.6 million, by a second kernel that was written apart from it (`test/kernel.mjs`); the
  compiler's fixed point over three generations; replay word for word; recordings against the
  translated machine; suppositions against histories really lived; the collector under stress;
  that spoilt code is refused by the proofs about code; that everything follows a change, and comes
  back. And by chance: clicks, keys and drags (`monkey`), and senseless changes of definitions, each
  refused, set right or undone, after which every point of the opening has to be as before (`spoil`).
* **Tested from inside**, at the press of a button (`43-witness.sn`): the compiler, the theorems,
  that the instruction set of the logic is that of the page, the roads, the stones, light sent
  back, compiled functions by chance, the two bodies, the past.
* **Neither**: the compiler as a whole, and that the browser does what the page says.

## Without a browser

`host/henge.c` is a second host, in one short file of C with remarks that say everything another
host has to do: the machine, texts, the door, how the image is packed. The build puts it into a
remark at the head of the finished file, with the three lines that take it out and run it. It answers
in a terminal, writes pictures, sends off copies, keeps the world in a file that browsers open, and
raises new ones. `test/elsewhere.test.mjs` takes it from the finished file and requires the same life,
word for word.

## Build and test

    node --stack-size=50000 build/build.mjs     # writes dist/henge.html
    node test/all.mjs                           # every test; names as arguments for some
    node test/browser.mjs                       # in Chromium and Firefox (needs Playwright)
    node test/look.mjs 'expression=>picture.png' '~60=>later.png'
    node test/anatomy-of.mjs 'go_to_stop 5'     # what one frame costs, exactly

0. A machine of its own surveys the grounds for this world and for that of doors, unless they are
   kept already for the same plan and surveyor (`dist/kept`).
1. `boot/stage0.js` runs the Sarsen compiler (chapters 01-06) in JavaScript, which compiles
   chapters 00-08 into a first image.
2. That image boots, compiles every chapter on the machine, and computes every value; so all theorems
   are proved. The new world takes over, erases its parent's code and values, lays out the plain, and
   paints a few pictures.
3. That moment is packed into one file.

The same sources give the same file, byte for byte, also where nothing was kept from an earlier build (with
the same version of Node: another one may pack the image in another way).

Values are computed in the order in which definitions mention each other. A definition in
the logic that uses another must mention it (`test/order.test.mjs`). Names, constructors and types
are global (`node test/names.mjs` lists clashes), and so are the names of chapters.
