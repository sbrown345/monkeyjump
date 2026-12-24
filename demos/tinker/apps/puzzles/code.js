app({
  name: "Code",
  about: "Crack a code of four colours in eight tries",
  color: "#d53f8c",
  icon: [
    "........",
    "##.##...",
    "##.##...",
    "........",
    "...##.##",
    "...##.##",
    "........",
    "########",
  ],
});

const COLORS = [RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE],
  TRIES = 8;
const my = keep({ won: 0 });
let secret, tries, guess, ended;
restart();

function restart() {
  secret = range(4).map(() => random(6));
  tries = [];
  guess = [];
  ended = "";
}

function draw() {
  const r = W * 0.027;
  for (let t = 0; t < TRIES; t++) {
    const y = H * (0.12 + t * 0.062),
      row = tries[t],
      shown = row
        ? row.guess
        : t === tries.length && !ended
          ? guess
          : [];
    for (let k = 0; k < 4; k++) {
      color(shown[k] == null ? "#2a2d35" : COLORS[shown[k]]);
      circle(W * (0.32 + k * 0.08), y, r);
    }
    if (!row) continue;
    color(WHITE);
    text(row.right, W * 0.64, y, TINY);
    color(GRAY);
    text(row.near, W * 0.72, y, TINY);
  }
  if (ended) {
    secret.forEach((c, k) => {
      color(COLORS[c]);
      circle(W * (0.32 + k * 0.12), H * 0.67, r * 1.4);
    });
    color(PINK);
    return button(ended, W * 0.3, H * 0.76, W * 0.4, H * 0.12, restart);
  }
  COLORS.forEach((c, i) => {
    color(c);
    button(
      "",
      W * (0.21 + i * 0.1),
      H * 0.66,
      W * 0.085,
      W * 0.085,
      () => add(i),
    );
  });
  color(GRAY);
  button(
    "Take back",
    W * 0.32,
    H * 0.79,
    W * 0.36,
    H * 0.1,
    () => guess.pop(),
    TINY,
  );
}

function add(c) {
  guess.push(c);
  if (guess.length < 4) return;
  const right = guess.filter((g, k) => g === secret[k]).length;
  // How many of each colour both have, whatever their places.
  const both = sum(
    range(6).map((v) => Math.min(count(guess, v), count(secret, v))),
  );
  tries.push({ guess, right, near: both - right });
  guess = [];
  if (right === 4) {
    my.won++;
    ended = "Cracked it!";
    vibrate(300);
  } else if (tries.length === TRIES) ended = "Out of tries";
}
