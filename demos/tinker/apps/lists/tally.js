app({
  name: "Tally",
  about: "Counts what you like, starting again each day",
  color: "#a78bfa",
  icon: [
    ".#.#.#.#.",
    ".#.#.#.##",
    ".#.#.#.#.",
    ".#.#.###.",
    ".#.#.#.#.",
    ".#.###.#.",
    ".#.#.#.#.",
    ".###.#.#.",
    "##.#.#.#.",
  ],
});

const my = keep({ names: ["Water", "Coffee", "Walks"] });
const day = keepToday({ counts: [] });

function draw() {
  const at = pages(my.names.length);
  color(PURPLE);
  card(my.names[at], day.counts[at] ?? 0, "today");
  buttons(["-", "+"], (i) => {
    day.counts[at] = Math.max(0, (day.counts[at] ?? 0) + (i ? 1 : -1));
  });
}

function onMenu() {
  menu("Tally", ["Count something new", "Remove one"], (choice) => {
    if (choice === 0)
      return ask("", (name) => {
        if (name) my.names.push(name);
      });
    if (my.names.length > 1)
      menu("Which?", my.names, (i) => {
        my.names.splice(i, 1);
        day.counts.splice(i, 1);
      });
  });
}
