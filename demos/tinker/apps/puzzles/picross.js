app({
  name: "Picross",
  about:
    "The numbers say how many cells in a row are filled. Find the picture",
  color: "#5a67d8",
  icon: [
    "##.##.##",
    "########",
    "########",
    "########",
    ".######.",
    "..####..",
    "...##...",
    "........",
  ],
});

const PICTURES = [
  ["Heart", ".#.#.", "#####", "#####", ".###.", "..#.."],
  ["House", "..#..", ".###.", "#####", ".#.#.", ".###."],
  ["Cup", "####.", "#####", "#####", "####.", ".##.."],
  ["Boat", "..#..", "..##.", "..#..", "#####", ".###."],
  ["Tree", "..#..", ".###.", "#####", "..#..", ".###."],
  ["Key", ".###.", ".#.#.", ".###.", "..#..", "..##."],
  ["Arrow", "..#..", ".###.", "#.#.#", "..#..", "..#.."],
  ["Crab", "#...#", "#.#.#", "#####", ".###.", "#.#.#"],
];
const my = keep({ level: 0 });
let goal, cells, board, done;
start();

function start() {
  const rows = PICTURES[my.level % PICTURES.length].slice(1);
  goal = rows
    .join("")
    .split("")
    .map((c) => (c === "#" ? 1 : 0));
  cells = Array(25).fill(0);
  done = false;
  show();
}

// The lengths of the filled runs, such as [2, 1].
function runs(line) {
  const out = [];
  let n = 0;
  for (const v of [...line, 0]) {
    if (v === 1) n++;
    else if (n) {
      out.push(n);
      n = 0;
    }
  }
  return out.length ? out : [0];
}
const row = (from, i) => from.slice(i * 5, i * 5 + 5);
const column = (from, i) => range(5).map((k) => from[k * 5 + i]);

// The first row and column of the board hold the numbers.
function show() {
  board = [""];
  const hint = (now, wanted) => [
    runs(now).join() === runs(wanted).join() ? 3 : 0,
    runs(wanted).join(" "),
  ];
  for (let i = 0; i < 5; i++)
    board.push(hint(column(cells, i), column(goal, i)));
  for (let i = 0; i < 25; i++) {
    if (i % 5 === 0)
      board.push(hint(row(cells, i / 5), row(goal, i / 5)));
    board.push(cells[i] === 2 ? [1, "x"] : cells[i] ? 2 : 1);
  }
}

function draw() {
  grid(board, 6, [BLACK, "#2a2d35", PURPLE, "#1f5136"], null, press);
  color(GRAY);
  text(`Picture ${my.level + (done ? 0 : 1)}`, W / 2, H * 0.08, TINY);
}

// Filled, then crossed out, then empty again.
function press(cell) {
  const x = (cell % 6) - 1,
    y = Math.floor(cell / 6) - 1,
    i = y * 5 + x;
  if (x < 0 || y < 0 || done) return;
  cells[i] = (cells[i] + 1) % 3;
  show();
  for (let k = 0; k < 5; k++)
    if (
      runs(row(cells, k)).join() !== runs(row(goal, k)).join() ||
      runs(column(cells, k)).join() !== runs(column(goal, k)).join()
    )
      return;
  toast(PICTURES[my.level % PICTURES.length][0]);
  vibrate(300);
  my.level++;
  done = true;
  setTimeout(start, 1500);
}
