app({
  name: "Compass",
  about: "Which way is north, and a course to keep to",
  color: "#e53e3e",
  icon: [
    "..####..",
    ".#..#.#.",
    "#...##.#",
    "#..###.#",
    "#.###..#",
    "#.##...#",
    ".#.#..#.",
    "..####..",
  ],
});

const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
let course = null;

function at(degrees, r) {
  const a = (degrees * Math.PI) / 180;
  return [W / 2 + Math.sin(a) * r, H / 2 - Math.cos(a) * r];
}

function draw() {
  const heading = compass();
  if (heading === null) return text("No compass", W / 2, H / 2, SMALL);
  for (let i = 0; i < 8; i++) {
    const [x, y] = at(i * 45 - heading, W * 0.41);
    color(i === 0 ? RED : i % 2 ? GRAY : WHITE);
    text(POINTS[i], x, y, i % 2 ? TINY : SMALL);
  }
  color(RED);
  const [nx, ny] = at(-heading, W * 0.3),
    [sx, sy] = at(-heading, W * 0.2);
  line(sx, sy, nx, ny, 8);
  if (course !== null) {
    const off = Math.round(
        ((((course - heading) % 360) + 540) % 360) - 180,
      ),
      [cx, cy] = at(course - heading, W * 0.29);
    color(TEAL);
    circle(cx, cy, W * 0.025);
    text(
      Math.abs(off) < 4
        ? "On course"
        : `${Math.abs(off)}° ${off > 0 ? "right" : "left"}`,
      W / 2,
      H * 0.65,
      TINY,
    );
  }
  color(WHITE);
  text(Math.round(heading) % 360, W / 2, H * 0.44, LARGE);
  color(GRAY);
  text(
    POINTS[Math.floor(heading / 45 + 0.5) % 8],
    W / 2,
    H * 0.55,
    SMALL,
  );
  refresh(200);
}

function onTap() {
  course = course === null ? compass() : null;
}
function onButton(name) {
  if (name === "start") onTap();
}
