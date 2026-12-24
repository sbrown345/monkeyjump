app({
  name: "Shopping",
  about:
    "Tick things off as they go in the basket. Quick to fill from what you often buy",
  color: "#38a169",
  icon: [
    "..#..#..",
    ".#....#.",
    "########",
    "#.#..#.#",
    "#.#..#.#",
    "#.#..#.#",
    "########",
    "........",
  ],
});

const OFTEN = [
  "Milk", "Bread", "Eggs", "Butter", "Cheese", "Apples", "Bananas",
  "Tomatoes", "Potatoes", "Onions", "Rice", "Pasta", "Coffee", "Tea",
  "Chicken", "Fish", "Yoghurt", "Toilet paper", "Soap",
];
const my = keep({
  items: [
    { name: "Milk", got: false },
    { name: "Bread", got: false },
  ],
});

function draw() {
  const left = my.items.filter((i) => !i.got).length;
  color(GREEN);
  rows(
    "Shopping",
    [
      { text: "+ Add", note: left ? `${left} to get` : "All done" },
      ...my.items.map((i) => ({ text: i.name, done: i.got })),
    ],
    (i) => {
      if (!i) return add();
      const item = my.items[i - 1];
      item.got = !item.got;
      vibrate(30);
    },
  );
}

function put(name) {
  if (name) my.items.unshift({ name, got: false });
}

function add() {
  const more = OFTEN.filter((n) => !my.items.some((i) => i.name === n));
  menu("Add", ["Something else…", ...more], (i, name) =>
    i ? put(name) : ask("", put),
  );
}

function onMenu() {
  menu("Shopping", ["Clear what I got", "Clear all"], (i) => {
    my.items = i ? [] : my.items.filter((x) => !x.got);
  });
}
