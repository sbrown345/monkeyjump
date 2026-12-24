app({
  name: "Binary",
  about: "The time in lights: hours, minutes and seconds as binary",
  color: "#22d3ee",
  icon: [
    "........",
    "##.##.##",
    "##.##.##",
    "........",
    "##....##",
    "##....##",
    "........",
    "........",
  ],
});

let help = false;

function draw() {
  const { hour, minute, second } = time();
  [
    [hour, RED, "h"],
    [minute, YELLOW, "m"],
    [second, TEAL, "s"],
  ].forEach(([v, c, name], row) => {
    const y = H * (0.3 + row * 0.2);
    for (let i = 0; i < 6; i++) {
      const bit = 32 >> i;
      if (row === 0 && bit > 16) continue;
      color(v & bit ? c : "#22252c");
      circle(W * (0.19 + i * 0.124), y, W * 0.048);
      color(v & bit ? BLACK : "#5a5f69");
      if (help) text(bit, W * (0.19 + i * 0.124), y, TINY);
    }
    color(GRAY);
    if (help) text(`${v}${name}`, W * 0.9, y, TINY);
  });
  color(GRAY);
  text("Tap for help", W / 2, H * 0.86, TINY);
  refresh(1000 - (now() % 1000) || 1000);
}

function onTap() {
  help = !help;
}
function onButton() {
  help = !help;
}
