app({
  name: "Heart",
  about: "Your pulse now, its zone, and the last hours",
  color: "#ff5a5f",
  icon: [
    ".##..##.",
    "########",
    "########",
    "########",
    ".######.",
    "..####..",
    "...##...",
    "........",
  ],
});

const ZONES = [
  ["Rest", GRAY],
  ["Easy", BLUE],
  ["Steady", GREEN],
  ["Hard", ORANGE],
  ["Most", RED],
];
const my = keep({ age: 40 });

function draw() {
  const bpm = heart(),
    most = 220 - my.age;
  if (pages(2) === 1) {
    const past = history("heart", 60),
      known = past.filter((v) => v !== null);
    color(RED);
    text("The last hours", W / 2, H * 0.17, SMALL);
    plot(past, W * 0.14, H * 0.3, W * 0.72, H * 0.36);
    color(GRAY);
    if (known.length)
      text(
        `${Math.min(...known)} to ${Math.max(...known)}, mean ${Math.round(sum(known) / known.length)}`,
        W / 2,
        H * 0.78,
        TINY,
      );
    return;
  }
  const zone = bpm
      ? clamp(Math.floor((bpm / most - 0.4) * 10), 0, 4)
      : 0,
    beat = now() % 1000 < 500 ? 1 : 0.9;
  color(ZONES[zone][1]);
  gauge((bpm ?? 0) / most);
  card(
    ZONES[zone][0],
    bpm ?? "--",
    `${bpm ? Math.round((bpm / most) * 100) : 0}% of ${most}`,
  );
  color(RED);
  pixels(
    [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."],
    W / 2,
    H * 0.78,
    W * 0.022 * beat,
  );
  refresh(500);
}

function onMenu() {
  askNumber("Your age", my.age, 10, 100, (n) => {
    my.age = n;
  });
}
