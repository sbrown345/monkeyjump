app({
  name: "Boxes",
  about: "Push every box onto a mark. You can't pull",
  color: "#a0692c",
  icon: [
    "########",
    "##....##",
    "#.#..#.#",
    "#..##..#",
    "#..##..#",
    "#.#..#.#",
    "##....##",
    "########",
  ],
});

// # wall, $ box, . mark, @ you
const LEVELS = [
  ["#######", "#     #", "# @$. #", "#     #", "#######"],
  ["#######", "#  .  #", "#  $  #", "#.$@  #", "#     #", "#######"],
  [
    "#######",
    "#.   .#",
    "# $ $ #",
    "#  @  #",
    "#  $  #",
    "#  .  #",
    "#######",
  ],
  ["#######", "#@ #  #", "# $ $ #", "#  #. #", "#   . #", "#######"],
  ["#######", "#..   #", "#.$$  #", "#  $@ #", "#     #", "#######"],
];
const my = keep({ level: 0 });
let cells, marks, at, before, width, done;
load_();

function load_() {
  const level = LEVELS[my.level % LEVELS.length],
    letters = level.join("").split("");
  width = level[0].length;
  marks = range(letters.length).filter((i) => letters[i] === ".");
  at = letters.indexOf("@");
  cells = letters.map((c) => (c === "#" ? 1 : c === "$" ? 2 : 0));
  before = [];
  done = false;
}

function draw() {
  const shown = cells.map((c, i) =>
    i === at
      ? 4
      : c === 2
        ? marks.includes(i)
          ? 5
          : 2
        : c === 1
          ? 1
          : marks.includes(i)
            ? 3
            : 0,
  );
  grid(
    shown,
    width,
    ["#1b1d22", "#4a5568", ORANGE, "#1b1d22", YELLOW, GREEN],
    ["", "", "", "o", "@", ""],
    tap,
  );
  color(WHITE);
  text(`Level ${my.level + (done ? 0 : 1)}`, W / 2, H * 0.08, TINY);
  color(GRAY);
  button("Undo", W * 0.4, H * 0.86, W * 0.2, H * 0.09, undo, TINY);
}

function undo() {
  if (before.length && !done) [cells, at] = before.pop();
}

function walk(step) {
  if (done) return;
  const to = at + step,
    beyond = to + step;
  if (cells[to] === 1 || (cells[to] === 2 && cells[beyond] !== 0))
    return;
  before.push([copy(cells), at]);
  if (before.length > 30) before.shift();
  if (cells[to] === 2) {
    cells[to] = 0;
    cells[beyond] = 2;
  }
  at = to;
  if (!marks.every((m) => cells[m] === 2)) return;
  vibrate(300);
  toast("Solved!");
  my.level++;
  done = true;
  setTimeout(load_, 900);
}

// A tap walks one step towards that cell.
function tap(i) {
  const dx = (i % width) - (at % width),
    dy = Math.floor(i / width) - Math.floor(at / width);
  if (dx || dy)
    walk(
      Math.abs(dx) > Math.abs(dy)
        ? dx < 0
          ? -1
          : 1
        : dy < 0
          ? -width
          : width,
    );
}

function onSwipe(way) {
  walk(
    way === "left"
      ? -1
      : way === "right"
        ? 1
        : way === "up"
          ? -width
          : width,
  );
}

function onMenu() {
  menu("Boxes", ["Start the level again", "Next level"], (i) => {
    if (i) my.level++;
    load_();
  });
}
