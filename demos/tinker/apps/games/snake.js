app({
  name: "Snake",
  about: "Eat, grow, and don't bite yourself. Swipe to turn",
  color: "#4cb963",
  icon: [
    "........",
    ".#####..",
    ".....#..",
    ".#####..",
    ".#......",
    ".#####.#",
    "........",
    "........",
  ],
});

const SIDE = 11,
  CELLS = SIDE * SIDE;
const my = keep({ best: 0 });
let body,
  way,
  next,
  food,
  playing = false,
  eaten = 0,
  clockId = 0;

function begin() {
  body = [60, 59, 58];
  way = next = 1;
  eaten = 0;
  place();
  playing = true;
  clearInterval(clockId);
  clockId = setInterval(step, 260);
}

function place() {
  do {
    food = random(CELLS);
  } while (body.includes(food));
}

function draw() {
  if (!playing) {
    color(GREEN);
    card("Snake", eaten, `Best ${my.best}`);
    return buttons(["Play"], begin);
  }
  const size = Math.floor((W * 0.68) / SIDE),
    left = (W - size * SIDE) / 2,
    top = (H - size * SIDE) / 2;
  color("#16241a");
  rect(left, top, size * SIDE, size * SIDE);
  color(GREEN);
  for (const c of body)
    rect(
      left + (c % SIDE) * size + 1,
      top + Math.floor(c / SIDE) * size + 1,
      size - 2,
      size - 2,
    );
  color(RED);
  circle(
    left + ((food % SIDE) + 0.5) * size,
    top + (Math.floor(food / SIDE) + 0.5) * size,
    size * 0.4,
  );
  color(WHITE);
  text(eaten, W / 2, H * 0.08, TINY);
}

function step() {
  const from = body[0],
    to = from + next,
    column = from % SIDE;
  way = next;
  const wall =
    to < 0 ||
    to >= CELLS ||
    (way === 1 && column === SIDE - 1) ||
    (way === -1 && column === 0);
  if (wall || body.includes(to)) {
    playing = false;
    clearInterval(clockId);
    my.best = Math.max(my.best, eaten);
    return vibrate(400);
  }
  body.unshift(to);
  if (to === food) {
    eaten++;
    place();
  } else body.pop();
}

function turn(to) {
  if (playing && to !== -way) next = to;
}

function onSwipe(to) {
  turn(
    to === "left"
      ? -1
      : to === "right"
        ? 1
        : to === "up"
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

// Up and Down turn left and right, as seen by the snake.
function onButton(name) {
  if (!playing) return begin();
  const turns = [1, SIDE, -1, -SIDE],
    at = turns.indexOf(way);
  if (name !== "start")
    turn(turns[(at + (name === "down" ? 1 : 3)) % 4]);
}
