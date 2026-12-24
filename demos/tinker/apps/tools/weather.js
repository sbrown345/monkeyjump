app({
  name: "Weather",
  about: "Now, and rain and warmth in the coming hours",
  color: "#63b3ed",
  icon: [
    "...###..",
    "..#...#.",
    ".##...##",
    "#.......",
    "########",
    "........",
    ".#..#..#",
    "#..#..#.",
  ],
});

function draw() {
  const w = weather(),
    page = pages(3);
  color(BLUE);
  if (!w)
    return card(
      "Weather",
      "?",
      "The watch has none yet. Connect your phone",
    );
  if (page === 0)
    return card(
      `${Math.round(w.low ?? 0)}° to ${Math.round(w.high ?? 0)}°`,
      `${Math.round(w.temp ?? 0)}°`,
      `Feels like ${Math.round(w.feels ?? w.temp ?? 0)}°`,
    );
  if (page === 1) {
    text("Rain, next 12 hours", W / 2, H * 0.17, SMALL);
    bars(w.rains, W * 0.15, H * 0.3, W * 0.7, H * 0.34, 100);
    color(GRAY);
    text(
      `Now ${w.rain ?? 0}%, wind ${Math.round(w.wind ?? 0)} km/h`,
      W / 2,
      H * 0.76,
      TINY,
    );
    return;
  }
  color(ORANGE);
  text("Warmth", W / 2, H * 0.17, SMALL);
  const known = w.temps.filter((t) => t !== null);
  plot(w.temps, W * 0.16, H * 0.32, W * 0.68, H * 0.32);
  color(GRAY);
  if (known.length)
    text(
      `${Math.round(Math.min(...known))}° to ${Math.round(Math.max(...known))}°`,
      W / 2,
      H * 0.76,
      TINY,
    );
}
