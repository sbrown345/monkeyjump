app({ name: "Notes", color: "#f2a33a", icon: ["##########", "#........#", "#.######.#", "#........#", "#.######.#", "#........#", "#.####...#", "#........#", "##########"] });

let notes = load("notes", ["Tap to add a note"]);
let at = 0;

function draw() {
  color("#f2a33a");
  list(["+ New note", ...notes], at, "Notes");
}

function keep() { save("notes", notes); }

function add() {
  ask("", (text) => {
    if (!text.trim()) return;
    notes.unshift(text);
    at = 1;
    keep();
  });
}

function open() {
  if (at === 0) return add();
  const i = at - 1;
  menu(notes[i], ["Edit", "Move to top", "Delete"], (choice) => {
    if (choice === 0) ask(notes[i], (text) => { notes[i] = text; keep(); });
    if (choice === 1) { notes.unshift(notes.splice(i, 1)[0]); at = 1; keep(); }
    if (choice === 2) { notes.splice(i, 1); at = Math.min(at, notes.length); keep(); toast("Deleted"); }
  });
}

function move(by) { at = (at + by + notes.length + 1) % (notes.length + 1); }

function onButton(name) {
  if (name === "start") open();
  else move(name === "up" ? -1 : 1);
}

function onSwipe(way) {
  if (way === "up") move(1);
  if (way === "down") move(-1);
  if (way === "right") exit();
}

function onTap(x, y) {
  const row = Math.floor((y - H / 2) / (H / 6) + 0.5);
  if (row === 0) return open();
  const next = at + row;
  if (next >= 0 && next <= notes.length) at = next;
}
