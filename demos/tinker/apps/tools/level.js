app({
  name: "Level",
  about: "A spirit level. Flat, or held upright against a wall",
  color: "#9ae600",
  icon: [
    "........",
    "########",
    "#......#",
    "#..##..#",
    "#..##..#",
    "#......#",
    "########",
    "........",
  ],
});

let zero = { x: 0, y: 0 };

function draw() {
  const g = tilt();
  if (!g) return text("No sensor", W / 2, H / 2, SMALL);
  const flat = Math.abs(g.z) > 0.7;
  const x = flat ? g.x - zero.x : 0,
    y = flat ? g.y - zero.y : 0;
  const angle = flat
    ? (Math.atan2(Math.sqrt(x * x + y * y), Math.abs(g.z)) * 180) /
      Math.PI
    : (Math.atan2(g.x, -g.y) * 180) / Math.PI;
  const good = Math.abs(angle) < 1;
  color(good ? GREEN : GRAY);
  if (flat) {
    ring(W / 2, H / 2, W * 0.42, 3);
    ring(W / 2, H / 2, W * 0.09, 3);
    color(good ? GREEN : YELLOW);
    circle(
      W / 2 - clamp(x * 2, -1, 1) * W * 0.36,
      H / 2 + clamp(y * 2, -1, 1) * W * 0.36,
      W * 0.07,
    );
  } else {
    const a = (angle * Math.PI) / 180,
      dx = Math.cos(a) * W * 0.45,
      dy = Math.sin(a) * W * 0.45;
    line(W / 2 - dx, H / 2 + dy, W / 2 + dx, H / 2 - dy, 6);
  }
  color(WHITE);
  text(
    `${Math.abs(angle).toFixed(1)}°`,
    W / 2,
    H * (flat ? 0.24 : 0.3),
    MEDIUM,
  );
  color(GRAY);
  text(
    flat ? "Tap to call this flat" : "Upright",
    W / 2,
    H * 0.78,
    TINY,
  );
  refresh(100);
}

function onTap() {
  const g = tilt();
  if (g) zero = { x: g.x, y: g.y };
}
function onButton() {
  onTap();
}
