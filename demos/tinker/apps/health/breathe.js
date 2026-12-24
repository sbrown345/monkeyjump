app({
  name: "Breathe",
  about: "Follow the circle: slow breathing for calm or for sleep",
  color: "#63b3ed",
  icon: [
    "..####..",
    ".#....#.",
    "#..##..#",
    "#.#..#.#",
    "#.#..#.#",
    "#..##..#",
    ".#....#.",
    "..####..",
  ],
});

// Seconds to breathe in, hold, breathe out, hold.
const KINDS = [
  ["Calm", [4, 0, 6, 0]],
  ["Box", [4, 4, 4, 4]],
  ["Sleep", [4, 7, 8, 0]],
];
const WORDS = ["In", "Hold", "Out", "Hold"];
const my = keep({ kind: 0, total: 0 });
let began = 0,
  stage = -1;

function draw() {
  const [name, times] = KINDS[my.kind];
  color(BLUE);
  if (!began) {
    card(
      name,
      times.filter((t) => t).join(" · "),
      `${Math.floor(my.total / 60)} minutes so far`,
    );
    return buttons(["Kind", "Start"], (i) => {
      if (i) {
        began = now();
        stage = -1;
      } else my.kind = (my.kind + 1) % 3;
    });
  }
  let t = ((now() - began) / 1000) % sum(times),
    s = 0;
  while (t >= times[s]) {
    t -= times[s];
    s++;
  }
  // The wrist feels each change, so you can close your eyes.
  if (s !== stage) {
    stage = s;
    vibrate(s === 0 ? 120 : 50);
  }
  const part = t / times[s],
    size = [part, 1, 1 - part, 0][s];
  color("#17324d");
  circle(W / 2, H / 2, W * 0.44);
  color(BLUE);
  circle(W / 2, H / 2, W * (0.14 + 0.28 * size));
  color(WHITE);
  text(WORDS[s], W / 2, H / 2, MEDIUM);
  refresh(80);
}

function onTap() {
  stop();
}
function onBack() {
  if (!began) return false;
  stop();
  return true;
}
function stop() {
  if (began) my.total += Math.round((now() - began) / 1000);
  began = 0;
}
