app({
  name: "Moon",
  about: "Tonight's moon, and when it is full or new",
  color: "#cbd5e0",
  icon: [
    "..####..",
    ".###....",
    "###.....",
    "###.....",
    "###.....",
    "###.....",
    ".###....",
    "..####..",
  ],
});

const MONTH = 29.530589,
  NEW = 947182440;
const NAMES = [
  "New moon", "Waxing crescent", "First quarter", "Waxing gibbous",
  "Full moon", "Waning gibbous", "Last quarter", "Waning crescent",
];

// Days since the last new moon, counted from one in January 2000.
function age(day) {
  return ((seconds() - NEW) / 86400 + day) % MONTH;
}

function draw() {
  const day = pages(8),
    days = age(day),
    part = days / MONTH,
    r = W * 0.22;
  color("#2a2d35");
  circle(W / 2, H * 0.37, r);
  color("#f0ead2");
  // Draws the lit side line by line, between the edge and the shadow's
  // ellipse.
  const edge = Math.cos(part * 2 * Math.PI);
  for (let y = -r + 2; y < r; y += 4) {
    const half = Math.sqrt(r * r - y * y),
      from = part < 0.5 ? half * edge : -half,
      to = part < 0.5 ? half : -half * edge;
    rect(W / 2 + from, H * 0.37 + y, Math.max(0, to - from), 4);
  }
  color(WHITE);
  text(NAMES[Math.floor(part * 8 + 0.5) % 8], W / 2, H * 0.68, SMALL);
  color(GRAY);
  const full = (MONTH * 1.5 - days) % MONTH;
  text(`Full in ${Math.round(full)} days`, W / 2, H * 0.78, TINY);
  text(day ? dateText(today() + day) : "Tonight", W / 2, H * 0.1, TINY);
}
