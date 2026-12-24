app({
  name: "Calculator",
  about: "Plus, minus, times and divided by",
  color: "#ed8936",
  icon: [
    "########",
    "#......#",
    "########",
    "#.#.#.##",
    "########",
    "#.#.#.##",
    "########",
    "#.#.#.##",
  ],
});

const KEYS = [
  "7", "8", "9", "/", "4", "5", "6", "x", "1", "2", "3", "-", "0", ".",
  "=", "+",
];
let shown = "0",
  kept = 0,
  op = "",
  fresh = true;

function draw() {
  color(GRAY);
  text(op ? `${kept} ${op}` : "", W / 2, H * 0.09, TINY);
  color(WHITE);
  text(shown, W / 2, H * 0.19, LARGE);
  KEYS.forEach((k, i) => {
    const y = Math.floor(i / 4);
    color(i % 4 === 3 ? ORANGE : k === "=" ? GREEN : "#2f343d");
    button(
      k,
      W * (0.18 + (i % 4) * 0.165),
      H * (0.29 + y * 0.155),
      W * 0.155,
      H * 0.145,
      () => press(k),
      MEDIUM,
    );
  });
}

function onSwipe(way) {
  if (way === "right") exit();
  else {
    shown = "0";
    op = "";
    fresh = true;
    toast("Cleared");
  }
}

function result() {
  // Whole numbers are exact, but wrap round after 2,147,483,647. Adding
  // and taking half makes a fraction, which doesn't.
  const v = Number(shown),
    about = work(kept + 0.5 - 0.5, v);
  return about !== null && Math.abs(about) < 2000000000
    ? work(kept, v)
    : about;
}

function work(kept, v) {
  if (op === "+") return kept + v;
  if (op === "-") return kept - v;
  if (op === "x") return kept * v;
  if (op === "/") return v === 0 ? null : kept / v;
  return v;
}

function press(k) {
  if (k >= "0" && k <= "9") {
    shown =
      fresh || shown === "0" ? k : shown.length < 9 ? shown + k : shown;
    fresh = false;
    return;
  }
  if (k === ".") {
    shown = fresh ? "0." : shown.includes(".") ? shown : `${shown}.`;
    fresh = false;
    return;
  }
  if (!fresh || k === "=") {
    const v = result();
    if (v === null) {
      shown = "0";
      op = "";
      fresh = true;
      return toast("You can't divide by 0");
    }
    shown = String(v);
    kept = v;
  } else kept = Number(shown);
  op = k === "=" ? "" : k;
  fresh = true;
}
