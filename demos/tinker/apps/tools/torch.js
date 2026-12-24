app({
  name: "Torch",
  about: "A white screen, a red one for the night, and SOS",
  color: "#faf089",
  icon: [
    ".######.",
    ".######.",
    "..####..",
    "...##...",
    "...##...",
    "...##...",
    "...##...",
    "...##...",
  ],
});

const SOS = [
  1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 0, 1, 0, 1,
  0, 1, 0, 0, 0, 0,
];
let said = true;
light(true);

function draw() {
  const page = pages(3),
    on = page < 2 || SOS[Math.floor(now() / 200) % SOS.length];
  clear(on ? (page === 1 ? "#b00010" : WHITE) : BLACK);
  color(page === 1 ? "#ffb3b3" : GRAY);
  if (said)
    text(
      ["Swipe for red", "Swipe for SOS", ""][page],
      W / 2,
      H * 0.85,
      TINY,
    );
  if (page === 2) refresh(200);
}

function onTap() {
  said = !said;
  light(true);
}
function onClose() {
  light(false);
}
