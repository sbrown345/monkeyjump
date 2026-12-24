app({
  name: "2048",
  about: "Swipe to join equal tiles",
  color: "#e4572e",
  icon: [
    "####.####",
    "#..#.#..#",
    "#..#.#..#",
    "####.####",
    ".........",
    "####.####",
    "####.#..#",
    "####.#..#",
    "####.####",
  ],
});

const COLORS = [
  "#23262d", "#3a4a63", "#3f6ea8", "#2f9e8f", "#4cb963", "#a3b83b",
  "#e0b13a", "#ee8f3c", "#e4572e", "#d63f6c", "#a64ac9", "#ffd93d",
  "#f7f3e3", "#9ae6b4",
];
const LABELS = [
  "", 2, 4, 8, 16, 32, 64, 128, 256, 512, "1K", "2K", "4K", "8K",
];
const my = keep({ cells: [], score: 0, best: 0, over: false });
if (!my.cells.length) restart();

function restart() {
  my.cells = Array(16).fill(0);
  my.score = 0;
  my.over = false;
  drop();
  drop();
}

function drop() {
  const free = range(16).filter((i) => my.cells[i] === 0);
  if (free.length) my.cells[pick(free)] = random(10) ? 1 : 2;
}

function draw() {
  grid(my.cells, 4, COLORS, LABELS);
  color(WHITE);
  text(my.over ? "Game over" : my.score, W / 2, H * 0.09, SMALL);
  color(GRAY);
  text(
    my.over ? "Tap to play again" : `Best ${my.best}`,
    W / 2,
    H * 0.91,
    TINY,
  );
}

// Slides one row or column towards its first cell. `step` is how far
// apart its cells are.
function slide(first, step) {
  const { cells } = my,
    line = [];
  let joined = false,
    moved = false;
  for (let i = 0; i < 4; i++) {
    const v = cells[first + i * step];
    if (v === 0) continue;
    if (!joined && line.length && line[line.length - 1] === v) {
      line[line.length - 1] = v + 1;
      my.score += 1 << (v + 1);
      joined = true;
    } else {
      line.push(v);
      joined = false;
    }
  }
  for (let i = 0; i < 4; i++) {
    const v = line[i] ?? 0,
      at = first + i * step;
    if (cells[at] !== v) {
      cells[at] = v;
      moved = true;
    }
  }
  return moved;
}

function stuck() {
  return my.cells.every(
    (v, i) =>
      v !== 0 && around(i, 4, 16).every((n) => my.cells[n] !== v),
  );
}

function onSwipe(way) {
  if (my.over) return;
  let moved = false;
  for (let i = 0; i < 4; i++) {
    const slid =
      way === "left"
        ? slide(i * 4, 1)
        : way === "right"
          ? slide(i * 4 + 3, -1)
          : way === "up"
            ? slide(i, 4)
            : slide(i + 12, -4);
    moved = slid || moved;
  }
  if (!moved) return;
  drop();
  my.over = stuck();
  my.best = Math.max(my.best, my.score);
}

function onTap() {
  if (my.over) restart();
}

function onButton(name) {
  if (my.over) return restart();
  onSwipe(name === "start" ? "left" : name);
}

function onMenu() {
  menu("2048", ["New game"], restart);
}
