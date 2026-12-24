app({ name: "Tally", color: "#a78bfa", icon: [".#.#.#.#.", ".#.#.#.##", ".#.#.#.#.", ".#.#.###.", ".#.#.#.#.", ".#.###.#.", ".#.#.#.#.", ".###.#.#.", "##.#.#.#."] });

// What you count, and how often today. It starts again each day.
let counts = load("counts", [{ name: "Water", n: 0 }, { name: "Coffee", n: 0 }, { name: "Walks", n: 0 }]);
let at = 0;
const { day } = time();
if (load("day", 0) !== day) {
  for (const c of counts) c.n = 0;
  save("day", day);
  save("counts", counts);
}

function draw() {
  const c = counts[at], middle = W / 2;
  color(GRAY);
  text(`${at + 1} of ${counts.length}`, middle, H * 0.12, TINY);
  color(PURPLE);
  text(c.name, middle, H * 0.24, MEDIUM);
  color(WHITE);
  text(c.n, middle, H * 0.46, HUGE);
  color(DARK);
  button("-", W * 0.2, H * 0.66, W * 0.24, H * 0.14, () => change(-1));
  color(PURPLE);
  button("+", W * 0.56, H * 0.66, W * 0.24, H * 0.14, () => change(1));
}

function change(by) {
  counts[at].n = Math.max(0, counts[at].n + by);
  save("counts", counts);
}

function move(by) { at = (at + by + counts.length) % counts.length; }

function onButton(name) {
  if (name === "start") change(1);
  else move(name === "up" ? -1 : 1);
}

function onSwipe(way) {
  if (way === "right") exit();
  else move(way === "down" ? -1 : 1);
}

function onMenu() {
  menu("Tally", ["Count something new", "Rename", "Remove"], (choice) => {
    if (choice === 0) ask("", (name) => { counts.push({ name, n: 0 }); at = counts.length - 1; save("counts", counts); });
    if (choice === 1) ask(counts[at].name, (name) => { counts[at].name = name; save("counts", counts); });
    if (choice === 2 && counts.length > 1) { counts.splice(at, 1); at = 0; save("counts", counts); }
  });
}
