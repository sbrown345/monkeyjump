app({
  name: "Mood",
  about:
    "One tap a day for how you feel, and the last month at a glance",
  color: "#f6e05e",
  icon: [
    "..####..",
    ".#....#.",
    "#.#..#.#",
    "#......#",
    "#.#..#.#",
    "#..##..#",
    ".#....#.",
    "..####..",
  ],
});

const NAMES = ["Awful", "Low", "Okay", "Good", "Great"],
  COLORS = [RED, ORANGE, YELLOW, "#a3d65c", GREEN];
// The last days with a mood, as { day, mood } with 0 to 4.
const my = keep({ days: [] });
const moodOf = (day) =>
  my.days.find((d) => d.day === day)?.mood ?? null;

let month;
work();

function work() {
  month = range(28).map((i) => moodOf(today() - 27 + i));
}

function face(x, y, r, mood) {
  color(COLORS[mood]);
  circle(x, y, r);
  color(BLACK);
  circle(x - r * 0.35, y - r * 0.2, r * 0.12);
  circle(x + r * 0.35, y - r * 0.2, r * 0.12);
  if (mood === 2)
    return line(x - r * 0.4, y + r * 0.4, x + r * 0.4, y + r * 0.4, 3);
  const up = mood < 2,
    deep = r * [0.5, 0.3, 0, 0.3, 0.5][mood];
  if (up) arc(x, y + r * 0.35 + deep, r * 0.45, -50, 50, 3);
  else arc(x, y + r * 0.4 - deep, r * 0.45, 130, 230, 3);
}

function draw() {
  color(YELLOW);
  if (pages(2) === 1) {
    text("Last 28 days", W / 2, H * 0.12, SMALL);
    return month.forEach((mood, i) => {
      color(mood === null ? DARK : COLORS[mood]);
      circle(
        W * (0.23 + (i % 7) * 0.09),
        H * (0.32 + Math.floor(i / 7) * 0.13),
        W * 0.035,
      );
    });
  }
  const mood = moodOf(today());
  text(
    mood !== null ? NAMES[mood] : "How are you today?",
    W / 2,
    H * 0.24,
    SMALL,
  );
  range(5).forEach((i) =>
    face(
      W * (0.17 + i * 0.165),
      H / 2,
      W * (mood === i ? 0.085 : 0.062),
      i,
    ),
  );
  color(GRAY);
  text(dateText(today()), W / 2, H * 0.74, TINY);
}

function set(i) {
  my.days = [
    ...my.days.filter((d) => d.day !== today()),
    { day: today(), mood: clamp(i, 0, 4) },
  ].slice(-30);
  work();
  vibrate(50);
}

function onTap(x, y) {
  if (y > H * 0.35 && y < H * 0.65)
    set(Math.floor((x / W - 0.0875) / 0.165));
}
function onButton() {
  set(((moodOf(today()) ?? 1) + 1) % 5);
}
