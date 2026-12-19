// Exercises stage0 on the prelude plus a few programs that stress the grammar.
import assert from 'node:assert/strict';
import { load, chapters, toList, fromList } from '../boot/run0.js';

const prelude = chapters().filter((c) => c.name === 'prelude');
const extra = { file: 'test.sn', text: `
type Tree a = Leaf | Node (Tree a) a (Tree a)

insert x t =
  match t with
    Leaf -> Node Leaf x Leaf
    Node l y r ->
      if x < y then Node (insert x l) y r
      else if x > y then Node l y (insert x r)
      else t

flatten t = match t with
  | Leaf -> []
  | Node l x r -> flatten l ++ [x] ++ flatten r

tree_sort xs = flatten (fold (\\t x -> insert x t) Leaf xs)

type Point = { px : Int, mut py : Int }

points () =
  let p = { px = 1, py = 2 }
  let q = { p with px = 10 }
  p.py <- 7
  (p.px, p.py, q.px, q.py)

loops n =
  let mut total = 0
  for i = 1 to n do
    if i % 3 == 0 then total <- total + i
  let mut k = n
  while k > 0 do
    total <- total + 1
    k <- k / 2
  for i = 3 downto 1 do total <- total * 2; total <- total + i
  total

closures =
  let fs = map (\\i -> \\x -> x * i) (range 1 4)
  map (\\f -> f 10) fs

risky n = try (if n > 3 then fail "big" else n) with
  | Fail m -> str_len m

classify n = match n with
  | 0 -> "zero"
  | n when n < 0 -> "neg"
  | 1 -> "one"
  | _ -> "many"

pipeline xs =
  xs
  |> filter (\\x -> x % 2 == 0)
  |> map (\\x -> x * x)
  |> sum

compose f g x = f (g x)

partial = compose (max 5) (min 9)

nested a b = match a with
  | Some x -> (match b with
    | Some y -> x + y
    | None -> x)
  | None -> 0

counter () =
  let c = ref 0
  let tick () = c := !c + 1
  tick (); tick ()
  !c

big n =
  let go i acc = if i == 0 then acc else go (i - 1) (acc + i)
  go n 0

-- partial application may leave any number of arguments up to nine
nine a b c d e f g h i = a - b + c - d + e - f + g - h + i

wide () =
  let f = nine 100
  f 1 2 3 4 5 6 7 8

-- operands are evaluated left to right, and each keeps the value it had
order () =
  let mut x = 1
  (x, (x <- 2; x), (x <- 3; x) + x)

-- a discarded value may be a list, a record or a constructor
discard () =
  let mut n = 0
  [1, 2]
  Some 3
  { px = 1, py = 2 }
  let _ = Some (n <- 5; n)
  n

tables () =
  let t = tbl ()
  for i = 0 to 999 do tbl_set t (str_int i) (i * i)
  tbl_del t "30"
  let u = itbl ()
  for i = 0 to 999 do itbl_set u (i * 7919) i
  (tbl_get t "31", tbl_get t "30", t.used, itbl_get u (500 * 7919))
` };
const { env: E } = load([...prelude, extra]);
const ints = (l) => fromList(l);
assert.deepEqual(ints(E.tree_sort(toList([3, 1, 2, 9, 5]))), [1, 2, 3, 5, 9]);
assert.deepEqual(E.points(), [1, 7, 10, 2]);
assert.equal(E.loops(10), ((18 + 4) * 2 + 3) * 4 + 2 * 2 + 1);
assert.deepEqual(ints(E.closures), [10, 20, 30, 40]);
assert.deepEqual([E.risky(2), E.risky(4)], [2, 3]);
assert.deepEqual([0, -4, 1, 8].map(E.classify), ['zero', 'neg', 'one', 'many']);
assert.equal(E.pipeline(toList([1, 2, 3, 4])), 20);
assert.deepEqual([E.partial(1), E.partial(7), E.partial(20)], [5, 7, 9]);
assert.equal(E.nested({ t: 1, f0: 3 }, { t: 1, f0: 4 }), 7);
assert.equal(E.counter(), 2);
assert.deepEqual(E.order(), [1, 2, 6]);
assert.equal(E.wide(), 100 - 1 + 2 - 3 + 4 - 5 + 6 - 7 + 8);
assert.equal(E.discard(), 5);
assert.equal(E.big(1000000), (1000000 * 1000001 / 2) | 0);
assert.deepEqual(E.tables(), [{ t: 1, f0: 961 }, { t: 0 }, 999, { t: 1, f0: 500 }]);
assert.equal(E.str_int(-1234), '-1234');
assert.equal(E.str_hex(0xbeef), '0xbeef');
assert.deepEqual(ints(E.sort((a, b) => a - b, toList([5, 3, 9, 1]))), [1, 3, 5, 9]);
assert.equal(E.str_search('hello world', 'wor', 0), 6);
console.log('stage0: prelude and grammar tests pass');
