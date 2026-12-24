app({
  name: "Picker",
  about: "Can't decide? It picks from your own lists",
  color: "#d69e2e",
  icon: [
    "..####..",
    ".#.#..#.",
    "#..#...#",
    "#..##..#",
    "#....###",
    "#......#",
    ".#....#.",
    "..####..",
  ],
});

const my = keep({
  lists: [
    {
      name: "Dinner",
      items: ["Pasta", "Curry", "Pizza", "Soup", "Salad", "Tacos"],
    },
    { name: "Yes or no", items: ["Yes", "No"] },
  ],
});
let shown = "?",
  spins = 0;

function draw() {
  const at = pages(my.lists.length),
    list_ = my.lists[at];
  color(YELLOW);
  card(list_.name, shown, spins ? "" : `${list_.items.length} choices`);
  buttons(["Edit", "Pick"], (i) => (i ? spin(list_) : edit(at)));
}

function spin(from) {
  if (spins || !from.items.length) return;
  spins = 12;
  const id = setInterval(() => {
    spins--;
    shown = pick(from.items);
    if (spins) return;
    clearInterval(id);
    vibrate(150);
  }, 90);
}

function edit(at) {
  const from = my.lists[at];
  menu(
    from.name,
    ["Add a choice", "Remove a choice", "New list", "Remove this list"],
    (i) => {
      if (i === 0)
        ask("", (t) => {
          if (t) from.items.push(t);
        });
      if (i === 1 && from.items.length)
        menu("Which?", from.items, (k) => from.items.splice(k, 1));
      if (i === 2)
        ask("", (name) => {
          if (name) my.lists.push({ name, items: [] });
        });
      if (i === 3 && my.lists.length > 1) my.lists.splice(at, 1);
    },
  );
}
