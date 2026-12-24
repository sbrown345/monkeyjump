app({
  name: "Lander",
  about: "Burn fuel, turn by turn, and touch down softly",
  color: "#718096",
  icon: [
    "...##...",
    "..####..",
    "..####..",
    ".######.",
    ".#.##.#.",
    "#..##..#",
    "#......#",
    "........",
  ],
});

const my = keep({ landed: 0 });
let height, speed, fuel, ended;
restart();

function restart() {
  height = 500;
  speed = 30;
  fuel = 240;
  ended = "";
}

function draw() {
  color("#3a3f4a");
  rect(0, H * 0.62, W, H * 0.38);
  const y = H * (0.57 - (0.42 * height) / 500);
  color(WHITE);
  pixels(
    ["..##..", ".####.", ".####.", "##..##", "#....#"],
    W * 0.24,
    y,
    W * 0.02,
  );
  color(speed > 10 ? RED : GREEN);
  text(`${Math.round(speed)} m/s`, W * 0.66, H * 0.24, SMALL);
  color(WHITE);
  text(
    `${Math.max(0, Math.round(height))} m`,
    W * 0.66,
    H * 0.36,
    SMALL,
  );
  color(fuel < 30 ? ORANGE : GRAY);
  text(`Fuel ${fuel}`, W * 0.66, H * 0.48, SMALL);
  color(WHITE);
  text(ended || "Burn how much?", W / 2, H * 0.67, TINY);
  color(BLUE);
  buttons(ended ? ["Again"] : ["0", "10", "20"], burn);
}

function burn(i) {
  if (ended) return restart();
  const used = Math.min(fuel, i * 10);
  fuel -= used;
  const next = speed + 5 - used * 0.7;
  height -= (speed + next) / 2;
  speed = next;
  if (height > 0) return;
  if (speed <= 10) {
    my.landed++;
    ended = `Landed! ${my.landed} so far`;
    beep(2);
  } else {
    ended = `Crashed at ${Math.round(speed)} m/s`;
    vibrate(600);
  }
}
