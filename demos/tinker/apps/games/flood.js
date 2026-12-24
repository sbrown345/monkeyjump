app({
  name: "Flood",
  about: "Spread your colour from the corner until it fills the board",
  color: "#d6457a",
  icon: [
    "####....",
    "####....",
    "######..",
    "######..",
    "########",
    "########",
    "########",
    "########",
  ],
});

const SIDE = 8,
  CELLS = SIDE * SIDE,
  MOST = 18;
const COLORS = [RED, YELLOW, GREEN, BLUE, PURPLE];
let cells, moves;
deal();

function deal() {
  cells = range(CELLS).map(() => random(5));
  moves = 0;
}

function done() {
  return cells.every((c) => c === cells[0]);
}

function draw() {
  grid(cells, SIDE, COLORS, null, (i) => fillWith(cells[i]));
  color(WHITE);
  text(
    done()
      ? "Filled it!"
      : moves >= MOST
        ? "Out of moves"
        : `${MOST - moves} moves left`,
    W / 2,
    H * 0.09,
    SMALL,
  );
  color(GRAY);
  text("Press a colour", W / 2, H * 0.91, TINY);
}

function fillWith(next) {
  if (done() || moves >= MOST) return deal();
  const from = cells[0];
  if (next === from) return;
  moves++;
  const todo = [0];
  while (todo.length) {
    const i = todo.pop();
    if (cells[i] !== from) continue;
    cells[i] = next;
    for (const n of around(i, SIDE, CELLS))
      if (cells[n] === from) todo.push(n);
  }
  if (done()) vibrate(200);
}
