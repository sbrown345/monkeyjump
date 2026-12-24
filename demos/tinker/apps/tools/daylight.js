app({
  name: "Daylight",
  about: "Sunrise, sunset and how much of the day is left",
  color: "#f6ad55",
  icon: [
    "#..##..#",
    ".#....#.",
    "..####..",
    "#.####.#",
    "#.####.#",
    "..####..",
    ".#....#.",
    "#..##..#",
  ],
});

function draw() {
  const s = sun(),
    { hour, minute } = time(),
    at = hour * 60 + minute;
  color(ORANGE);
  if (!s)
    return card(
      "Daylight",
      "?",
      "The watch doesn't know where it is yet",
    );
  // The day as a ring, with midnight at the bottom.
  const angle = (m) => m / 4 + 180;
  color("#20304d");
  ring(W / 2, H / 2, W * 0.44, 14);
  color(ORANGE);
  arc(
    W / 2,
    H / 2,
    W * 0.44,
    angle(s.rise),
    angle(s.set < s.rise ? s.set + 1440 : s.set),
    14,
  );
  const a = (angle(at) * Math.PI) / 180;
  color(YELLOW);
  circle(
    W / 2 + Math.sin(a) * W * 0.44,
    H / 2 - Math.cos(a) * W * 0.44,
    W * 0.035,
  );
  const day = at >= s.rise && at < s.set,
    wait = day ? s.set - at : (s.rise - at + 1440) % 1440;
  color(WHITE);
  text(hours(wait * 60), W / 2, H * 0.42, HUGE);
  color(GRAY);
  text(day ? "until sunset" : "until sunrise", W / 2, H * 0.6, SMALL);
  color(ORANGE);
  text(
    `${hours(s.rise * 60)} – ${hours(s.set * 60)}`,
    W / 2,
    H * 0.7,
    TINY,
  );
  refresh(20000);
}
