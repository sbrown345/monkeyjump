app({
  name: "Maze",
  about: "Find the way out. Swipe to walk",
  color: "#38a169",
  icon: [
    "########",
    "#...#..#",
    "#.#.#.##",
    "#.#...##",
    "#.####.#",
    "#......#",
    "####.###",
    "########",
  ],
});

const SIDE = 13,
  CELLS = SIDE * SIDE;
const my = keep({ solved: 0 });
let walls, shown, at;
make();

// Walks at random between the rooms at odd places, and breaks the wall
// to each new one.
function make() {
  walls = Array(CELLS).fill(1);
  const path = [SIDE + 1];
  walls[SIDE + 1] = 0;
  while (path.length) {
    const here = path[path.length - 1],
      ways = [];
    if (here % SIDE > 2 && walls[here - 2]) ways.push(-1);
    if (here % SIDE < SIDE - 3 && walls[here + 2]) ways.push(1);
    if (here > SIDE * 3 && walls[here - SIDE * 2]) ways.push(-SIDE);
    if (here < CELLS - SIDE * 3 && walls[here + SIDE * 2])
      ways.push(SIDE);
    if (!ways.length) {
      path.pop();
      continue;
    }
    const way = pick(ways);
    walls[here + way] = walls[here + way * 2] = 0;
    path.push(here + way * 2);
  }
  shown = copy(walls);
  shown[CELLS - SIDE - 2] = 3;
  at = SIDE + 1;
  shown[at] = 4;
}

function draw() {
  grid(shown, SIDE, [BLACK, "#2f5d50", "#1d2b26", ORANGE, YELLOW]);
  color(GRAY);
  text(`${my.solved} solved`, W / 2, H * 0.07, TINY);
}

// Runs on until there is a choice.
function run(step) {
  while (walls[at + step] === 0) {
    shown[at] = 2;
    at += step;
    shown[at] = 4;
    if (at === CELLS - SIDE - 2) {
      my.solved++;
      vibrate(300);
      toast("Out!");
      return make();
    }
    if (around(at, SIDE, CELLS).filter((n) => !walls[n]).length > 2)
      return;
  }
}

function onSwipe(way) {
  run(
    way === "left"
      ? -1
      : way === "right"
        ? 1
        : way === "up"
          ? -SIDE
          : SIDE,
  );
}

function onTap(x, y) {
  const dx = x - W / 2,
    dy = y - H / 2;
  onSwipe(
    Math.abs(dx) > Math.abs(dy)
      ? dx < 0
        ? "left"
        : "right"
      : dy < 0
        ? "up"
        : "down",
  );
}
