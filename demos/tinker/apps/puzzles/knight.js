app({
  name: "Knight",
  about: "Visit every square once with a chess knight",
  color: "#4a5568",
  icon: [
    "..##....",
    ".####...",
    "######..",
    "##.###..",
    "...###..",
    "..####..",
    ".######.",
    ".######.",
  ],
});

const SIDE = 5,
  CELLS = 25;
const my = keep({ best: 0 });
let path = [],
  free,
  cells;

const jump = (a, b) => {
  const dx = Math.abs((a % SIDE) - (b % SIDE)),
    dy = Math.abs(Math.floor(a / SIDE) - Math.floor(b / SIDE));
  return dx * dy === 2;
};
const last = () => path[path.length - 1];
work();

function work() {
  free = range(CELLS).filter(
    (i) => !path.includes(i) && (!path.length || jump(last(), i)),
  );
  cells = range(CELLS).map((i) =>
    i === last() ? 3 : path.includes(i) ? 2 : free.includes(i) ? 1 : 0,
  );
}

function draw() {
  grid(
    cells,
    SIDE,
    ["#23262d", "#2f5d50", "#4a5568", YELLOW],
    ["", "", "x", "K"],
    go,
  );
  color(WHITE);
  text(
    path.length === CELLS
      ? "The whole board!"
      : free.length
        ? `${path.length} of ${CELLS}`
        : `Stuck at ${path.length}`,
    W / 2,
    H * 0.09,
    SMALL,
  );
  color(GRAY);
  button(
    "Undo",
    W * 0.36,
    H * 0.87,
    W * 0.28,
    H * 0.09,
    () => {
      path.pop();
      work();
    },
    TINY,
  );
}

function go(i) {
  if (!free.length) {
    path = [];
    return work();
  }
  if (!free.includes(i)) return;
  path.push(i);
  work();
  my.best = Math.max(my.best, path.length);
  if (path.length === CELLS) vibrate(500);
}
