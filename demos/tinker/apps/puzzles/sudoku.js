app({
  name: "Sudoku",
  about: "A small one: 1 to 6 once in each row, column and box",
  color: "#2c7a7b",
  icon: [
    "########",
    "#..#...#",
    "#..#...#",
    "########",
    "#..#...#",
    "#..#...#",
    "#..#...#",
    "########",
  ],
});

const N = 6;
const my = keep({
  answer: [],
  cells: [],
  fixed: [],
  solved: 0,
  solvedThis: false,
});
let wrong = -1;
if (!my.cells.length) make();

// Shuffles a pattern that is right by its form, then takes numbers
// away.
function make() {
  my.solvedThis = false;
  const rows = [
      ...shuffle([0, 1]),
      ...shuffle([2, 3]),
      ...shuffle([4, 5]),
    ],
    columns = [...shuffle([0, 1, 2]), ...shuffle([3, 4, 5])],
    names = shuffle([1, 2, 3, 4, 5, 6]);
  my.answer = [];
  for (const r of rows)
    for (const c of columns)
      my.answer.push(names[(r * 3 + Math.floor(r / 2) + c) % N]);
  my.fixed = my.answer.map(() => true);
  for (const i of shuffle(range(36)).slice(0, 18)) my.fixed[i] = false;
  my.cells = my.answer.map((v, i) => (my.fixed[i] ? v : 0));
}

function draw() {
  const cells = my.cells.map((v, i) => [
    i === wrong
      ? 4
      : ((Math.floor((i % N) / 3) + Math.floor(i / 12)) % 2) +
        (my.fixed[i] ? 0 : 2),
    v || "",
  ]);
  grid(
    cells,
    N,
    ["#234e52", "#3b3f4a", "#7fd6cf", "#c3c8d2", RED],
    null,
    put,
  );
  color(GRAY);
  text(
    my.solvedThis ? "Solved! Press for another" : "Press a light cell",
    W / 2,
    H * 0.92,
    TINY,
  );
}

// Some puzzles have more than one answer, so it looks for the same
// number twice rather than at the one it began with.
function clashes(i) {
  const row = Math.floor(i / N),
    box = Math.floor(row / 2) * 2 + Math.floor((i % N) / 3);
  return my.cells.some((v, k) => {
    const there = Math.floor(k / N);
    return (
      k !== i &&
      v === my.cells[i] &&
      (there === row ||
        k % N === i % N ||
        Math.floor(there / 2) * 2 + Math.floor((k % N) / 3) === box)
    );
  });
}

// Each tap counts the cell up, and a full board is checked.
function put(i) {
  wrong = -1;
  if (my.solvedThis) return make();
  if (my.fixed[i]) return;
  my.cells[i] = (my.cells[i] + 1) % (N + 1);
  if (my.cells.includes(0)) return;
  wrong = range(36).findIndex(clashes);
  if (wrong < 0) {
    my.solvedThis = true;
    my.solved++;
    vibrate(300);
    toast(`${my.solved} solved`);
  }
}

function onMenu() {
  menu("Sudoku", ["New puzzle", "Clear mine"], (i) => {
    if (i && !my.solvedThis)
      my.cells = my.answer.map((v, k) => (my.fixed[k] ? v : 0));
    else make();
  });
}
