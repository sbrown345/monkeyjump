app({
  name: "Coin",
  about: "Heads or tails, and how often each came up",
  color: "#d69e2e",
  icon: [
    "..####..",
    ".######.",
    "###..###",
    "##.#####",
    "###..###",
    "#####.##",
    ".##..##.",
    "..####..",
  ],
});

const my = keep({ heads: 0, tails: 0 });
let side = "",
  spin = 0;

function draw() {
  const wide = spin ? Math.abs(Math.cos(spin)) : 1,
    r = W * 0.17;
  color("#8a6414");
  rect(
    W / 2 - r * wide - 4,
    H * 0.38 - r,
    r * 2 * wide + 8,
    r * 2,
    r * wide,
  );
  color(YELLOW);
  rect(W / 2 - r * wide, H * 0.38 - r, r * 2 * wide, r * 2, r * wide);
  color(BLACK);
  if (!spin) text(side ? side[0] : "?", W / 2, H * 0.38, LARGE);
  color(WHITE);
  text(spin ? "" : side, W / 2, H * 0.62, SMALL);
  color(GRAY);
  text(`${my.heads} heads, ${my.tails} tails`, W / 2, H * 0.12, TINY);
  color(YELLOW);
  buttons(["Toss"], toss);
  if (!spin) return;
  refresh(70);
}

function toss() {
  if (spin) return;
  spin = 0.1;
  const id = setInterval(() => {
    spin += 0.8;
    if (spin < 11) return;
    clearInterval(id);
    spin = 0;
    side = random(2) ? "Heads" : "Tails";
    if (side === "Heads") my.heads++;
    else my.tails++;
    vibrate(80);
  }, 80);
}

function onMenu() {
  menu("Coin", ["Count from 0"], () => {
    my.heads = my.tails = 0;
  });
}
