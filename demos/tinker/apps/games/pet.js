app({
  name: "Pet",
  about:
    "Feed it, play with it, let it sleep. It gets older while you're away",
  color: "#ed64a6",
  icon: [
    ".#....#.",
    ".##..##.",
    "########",
    "#.####.#",
    "########",
    "###..###",
    ".######.",
    "..#..#..",
  ],
});

const HOUR = 3600;
const my = keep({
  born: 0,
  seen: 0,
  food: 80,
  fun: 80,
  rest: 80,
  name: "Pip",
});
if (!my.born) my.born = my.seen = seconds();

const BODY = [
  ".b....b.", ".bb..bb.", "bbbbbbbb", "bebbbbeb", "bbbbbbbb",
  "bbbmmbbb", ".bbbbbb.", "..b..b..",
];

// What went by since the last look, asleep or awake.
function live() {
  const hours = (seconds() - my.seen) / HOUR;
  my.seen = seconds();
  my.food = clamp(my.food - hours * 6, 0, 100);
  my.fun = clamp(my.fun - hours * 5, 0, 100);
  my.rest = clamp(my.rest - hours * 4, 0, 100);
}

function draw() {
  const least = Math.min(my.food, my.fun, my.rest),
    days = Math.floor((seconds() - my.born) / 86400);
  color(PINK);
  text(
    `${my.name}, ${days} ${days === 1 ? "day" : "days"} old`,
    W / 2,
    H * 0.12,
    TINY,
  );
  const hop = now() % 1000 < 500 && least > 30 ? H * 0.015 : 0;
  pixels(BODY, W / 2, H * 0.33 - hop, W * 0.035, {
    b: least > 30 ? PINK : "#8a6f7c",
    e: least > 30 ? BLACK : RED,
    m: BLACK,
  });
  [
    ["Food", my.food, ORANGE],
    ["Fun", my.fun, YELLOW],
    ["Rest", my.rest, BLUE],
  ].forEach(([name, v, c], i) => {
    color(GRAY);
    text(name, W * 0.3, H * (0.52 + i * 0.065), TINY, RIGHT);
    color(DARK);
    rect(W * 0.34, H * (0.51 + i * 0.065), W * 0.4, H * 0.02, 4);
    color(c);
    rect(
      W * 0.34,
      H * (0.51 + i * 0.065),
      Math.max(1, (W * 0.4 * v) / 100),
      H * 0.02,
      4,
    );
  });
  color(PINK);
  buttons(["Feed", "Play", "Nap"], care);
  refresh(500);
}

function care(i) {
  live();
  if (i === 0) my.food = Math.min(100, my.food + 25);
  if (i === 1) {
    my.fun = Math.min(100, my.fun + 25);
    my.food = Math.max(0, my.food - 4);
    my.rest = Math.max(0, my.rest - 6);
  }
  if (i === 2) my.rest = Math.min(100, my.rest + 30);
  tone([523, 659, 440][i], 120);
}

live();

function onMenu() {
  menu(my.name, ["Rename"], () =>
    ask(my.name, (name) => {
      my.name = name;
    }),
  );
}
