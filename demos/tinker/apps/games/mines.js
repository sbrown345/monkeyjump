app({
  name: "Mines",
  about: "Clear the field without touching a mine",
  color: "#c94f4f",
  icon: [
    "...##...",
    ".#.##.#.",
    "..####..",
    "########",
    "########",
    "..####..",
    ".#.##.#.",
    "...##...",
  ],
});

const SIDE = 7,
  CELLS = SIDE * SIDE,
  MINES = 7;
const COVERED = 9,
  FLAG = 10,
  BANG = 11;
const COLORS = [
  "#1b1d22",
  "#1b1d22",
  "#1b1d22",
  "#1b1d22",
  "#1b1d22",
  "#1b1d22",
  "#1b1d22",
  "#1b1d22",
  "#1b1d22",
  "#4a5568",
  ORANGE,
  RED,
];
const LABELS = ["", 1, 2, 3, 4, 5, 6, 7, 8, "", "!", "*"];
const my = keep({ won: 0 });
let shown, mines, flagging, over;
restart();

function restart() {
  shown = Array(CELLS).fill(COVERED);
  mines = [];
  flagging = false;
  over = "";
}

function draw() {
  grid(shown, SIDE, COLORS, LABELS, press);
  color(flagging ? ORANGE : GRAY);
  button(
    over ? "Again" : flagging ? "Flag" : "Dig",
    W * 0.36,
    H * 0.86,
    W * 0.28,
    H * 0.1,
    () => {
      if (over) restart();
      else flagging = !flagging;
    },
    TINY,
  );
  color(WHITE);
  text(
    over || `${MINES - count(shown, FLAG)} left`,
    W / 2,
    H * 0.08,
    TINY,
  );
}

function open(first) {
  const todo = [first];
  while (todo.length) {
    const i = todo.pop();
    if (shown[i] !== COVERED) continue;
    const near = around(i, SIDE, CELLS, true);
    shown[i] = near.filter((n) => mines.includes(n)).length;
    if (shown[i] === 0)
      for (const n of near) if (shown[n] === COVERED) todo.push(n);
  }
}

function press(i) {
  if (over) return restart();
  if (flagging) {
    if (shown[i] >= COVERED)
      shown[i] = shown[i] === FLAG ? COVERED : FLAG;
    return;
  }
  if (shown[i] !== COVERED) return;
  // The mines come after the first press, so that one is never a mine.
  if (!mines.length) {
    const safe = [i, ...around(i, SIDE, CELLS, true)];
    mines = shuffle(
      range(CELLS).filter((c) => !safe.includes(c)),
    ).slice(0, MINES);
  }
  if (mines.includes(i)) {
    for (const m of mines) shown[m] = BANG;
    over = "Boom!";
    return vibrate(600);
  }
  open(i);
  if (shown.filter((v) => v >= COVERED).length > MINES) return;
  my.won++;
  over = `Cleared! Won ${my.won}`;
  beep(2);
}
