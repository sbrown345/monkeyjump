app({
  name: "Simon",
  about: "Repeat the lights and notes. One more each time",
  color: "#3aa675",
  icon: [
    ".######.",
    "###..###",
    "##....##",
    "#......#",
    "#......#",
    "##....##",
    "###..###",
    ".######.",
  ],
});

const COLORS = [GREEN, RED, YELLOW, BLUE],
  DIM = ["#17452a", "#4d1c1e", "#4d4213", "#183150"],
  NOTES = [392, 330, 262, 196];
const my = keep({ best: 0 });
let order = [],
  at = 0,
  lit = -1,
  showing = false;

function draw() {
  if (!order.length) {
    color(GREEN);
    card(
      "Simon",
      my.best || "Ready?",
      my.best ? "Your longest" : "Repeat the lights",
    );
    return buttons(["Start"], more);
  }
  const s = W * 0.3;
  for (let i = 0; i < 4; i++) {
    color(lit === i ? COLORS[i] : DIM[i]);
    button(
      "",
      W / 2 + (i % 2 ? 4 : -s - 4),
      H / 2 + (i > 1 ? 4 : -s - 4),
      s,
      s,
      () => press(i),
    );
  }
  color(WHITE);
  text(showing ? "Watch" : "Your turn", W / 2, H * 0.1, TINY);
  text(order.length, W / 2, H * 0.9, TINY);
}

function flash(i) {
  lit = i;
  tone(NOTES[i], 250);
  setTimeout(() => {
    lit = -1;
  }, 280);
}

function show(k) {
  if (k >= order.length) {
    showing = false;
    at = 0;
    return;
  }
  flash(order[k]);
  setTimeout(() => show(k + 1), 520);
}

function more() {
  order.push(random(4));
  showing = true;
  setTimeout(() => show(0), 700);
}

function press(i) {
  if (showing) return;
  flash(i);
  if (order[at] !== i) {
    my.best = Math.max(my.best, order.length - 1);
    order = [];
    beep(3);
    return;
  }
  at++;
  if (at === order.length) more();
}
