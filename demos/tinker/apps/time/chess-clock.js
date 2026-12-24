app({
  name: "Chess clock",
  about: "Two clocks. Press yours when you have moved",
  color: "#4a5568",
  icon: [
    "........",
    "########",
    "#..##..#",
    "#.####.#",
    "#..##..#",
    "#..##..#",
    "########",
    "........",
  ],
});

const my = keep({ minutes: 5, bonus: 3 });
let left, turn, since;
restart();

function restart() {
  left = [my.minutes * 60000, my.minutes * 60000];
  turn = -1;
  since = 0;
}

const remains = (who) =>
  Math.max(0, left[who] - (turn === who && since ? now() - since : 0));

function draw() {
  for (const who of [0, 1]) {
    const ms = remains(who),
      y = who ? H / 2 + 2 : 0;
    color(turn === who ? (ms < 30000 ? RED : "#2b6cb0") : "#1c1f25");
    rect(0, y, W, H / 2 - 2);
    color(WHITE);
    text(
      ms < 20000
        ? (ms / 1000).toFixed(1)
        : duration(Math.ceil(ms / 1000)),
      W / 2,
      H * (who ? 0.68 : 0.32),
      HUGE,
    );
  }
  color(GRAY);
  text(
    turn < 0
      ? `${my.minutes} min + ${my.bonus} s`
      : since
        ? "Pause"
        : "Go on",
    W / 2,
    H / 2,
    TINY,
  );
  if (!since) return;
  if (remains(turn) === 0) {
    left[turn] = 0;
    since = 0;
    vibrate(1500);
    return;
  }
  refresh(remains(turn) < 20000 ? 100 : 500);
}

function press(who) {
  if (remains(0) === 0 || remains(1) === 0) return restart();
  if (turn === 1 - who) return;
  if (turn === who && since) left[who] = remains(who) + my.bonus * 1000;
  turn = 1 - who;
  since = now();
  vibrate(40);
}

function pause() {
  if (turn < 0) return onMenu();
  if (since) {
    left[turn] = remains(turn);
    since = 0;
  } else since = now();
}

function onTap(x, y) {
  if (Math.abs(y - H / 2) < H * 0.07) pause();
  else press(y < H / 2 ? 0 : 1);
}
function onButton(name) {
  if (name === "start") pause();
  else press(name === "up" ? 0 : 1);
}
function onMenu() {
  menu("Chess clock", ["Start again", "Set the time"], (i) =>
    i
      ? askNumber("Minutes each", my.minutes, 1, 90, (m) =>
          askNumber("Seconds a move", my.bonus, 0, 60, (s) => {
            my.minutes = m;
            my.bonus = s;
            restart();
          }),
        )
      : restart(),
  );
}
