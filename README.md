# Henge

**A computer that can answer *why*, all the way down.**

### [Open Henge](https://igentai.github.io/henge/)

![The name Henge beside a great circle of stones with golden paths of light](pictures/opening.png)

Click any point of the picture and ask *why?* Henge lives that moment again, exactly, and follows the
cause back: from a coloured dot to the letter it belongs to, to the sum that gave the number, to the line of
source or the key you pressed.

It can do that because everything in it was made for it, from the bottom up: a small physics of light and
stones, a computer built of those stones, a language with its own compiler, the letters on the screen, and
proofs that lead from the law of light to what programs do. All of it lies open on one plain that you can walk
through, and all of it can be changed while it runs.

Henge is one HTML file of 12 MB. It needs no network, no installation and no server. It uses no third-party
code and contains no AI model.

## One question, followed

The `4` in the answer `42` was asked why it is there. Thirteen steps lead back to the page on which the
question was written:

![Thirteen steps that lead from a point of the picture back to a page of the book](pictures/why.png)

[Try it on that page.](https://igentai.github.io/henge/#Ask%20why)

## The computer underneath

Light goes straight ahead and stones turn it. One kind of stone turns it left and right by turns, so it
remembers. That is all the physics there is, and it loses nothing: light that is sent back undoes what it did.

From 4,156 such stones and 15,315 roads between them a complete computer is laid, worked by a single photon.
Here it is at `gcd 1071 462`. The slanted blocks are the stones that remember, the little wheels only turn
light round corners, and gold is where it has just been:

![A point of light among stones and wheels, its path golden](pictures/light.png)

## Things to try first

- Press **why?** and click on anything. Then press *the whole story*.
- On [Make something](https://igentai.github.io/henge/#Make%20something), change a number in the tree and
  press Ctrl+Enter.
- Press **past**, pick out something you did, and ask *what if you had not?*
- Let the photon work out `gcd 1071 462`, go and watch it, and then *send it back*.
- Change the colour of the ground: find `turf`, press *change*, write another colour, put it in place.
- Go to [Other worlds](https://igentai.github.io/henge/#Other%20worlds), let the quarry find what can be
  built under another law of light, and go there.
- Go to [See for yourself](https://igentai.github.io/henge/#See%20for%20yourself) and have the machine test
  its own claims.

*Take the walk* at the upper left leads through all of it. **map** shows where everything stands.

![Six small networks with light going through them](pictures/other-worlds.png)

## How far to trust it

**Proved**, by a small proof kernel inside Henge, from two axioms: that these stones, wired as the plan has
them, carry out every program as the instruction set says; and that light finds the greatest common divisor of
any two numbers, by the code that Henge's own compiler made of Euclid's algorithm. There are 580 theorems. If
you change something they speak of, they are proved again, or fall.

![Stones with theorems written on them](pictures/avenue.png)

**Taken for granted by those proofs**: that the roads lead where the plan has them, that the memory outside the
circle behaves as a memory, and that the proof kernel itself is right.

**Tested, not proved**: every one of the 15,315 roads, by sending light along it; the compiler as a whole; and
that the browser runs the machine correctly. A second proof checker, written separately, followed all 1.6
million steps and agreed. But both were written by the same author, and nobody outside has reviewed them yet.
If you find a hole, please open an issue.

[DESIGN.md](DESIGN.md) has the full account of what is proved, tested and assumed.

## Limits

- The stones do some hundred instructions a second. They are there to be watched; everyday work is done by a
  faster body in your browser.
- *Why?* follows copied values exactly. Where a value was computed from several others, it chooses by rule of
  thumb which one to follow. You can always ask about the others.
- Only small functions can have their compiled code proved.
- On telephones it has only been tried in emulation.

## Keep it

Henge is meant to be kept. Download [`dist/henge.html`](dist/henge.html) (the download button is at the upper
right of that page) and open it from your disk.

What you make in it can be kept as a new file, or sent to somebody else as a short text. Henge can even raise
a new copy of itself from its own source; if you have changed nothing, that is the same world to the last word.

And should there be no browsers one day: at the head of the file stands a program of less than five hundred
lines of C, with the three commands that take it out and run Henge in a terminal.

## Build it yourself

Node 22 is all that is needed.

    node --stack-size=50000 build/build.mjs     # writes dist/henge.html, in two or three minutes
    node test/all.mjs                           # runs all 35 tests, in about half an hour

With the same version of Node, the build gives the same file, byte for byte.

| | |
|---|---|
| `dist/henge.html` | the finished thing |
| `src/` | the world, in its own language, Sarsen: one chapter a file |
| `host/` | what the browser has to do, and the same in C |
| `boot/` | a translator from Sarsen to JavaScript, needed once to begin |
| `quarry/` | the first searches for the smallest networks of stones, in C |
| `build/`, `test/` | see [DESIGN.md](DESIGN.md) |

## Who made this

Henge was designed and written by Maestro, the AI software engineering system of
[iGent AI](https://igent.ai), in about 22 hours in December 2026. The brief was open: a day of time, and the
freedom to choose what to build.

## Licence

[MIT](LICENSE): use it, change it and pass it on.
