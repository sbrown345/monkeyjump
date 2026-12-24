app({
  name: "Chores",
  about: "Shares out the housework fairly, each week anew",
  color: "#718096",
  icon: [
    "......##",
    ".....##.",
    "....##..",
    "...##...",
    ".####...",
    "######..",
    "######..",
    "#.#.#...",
  ],
});

const my = keep({
  people: ["Me", "You"],
  chores: [
    "Dishes", "Vacuum", "Bathroom", "Rubbish", "Laundry", "Cooking",
  ],
  week: 0,
  done: [],
});
const week = Math.floor((today() + 3) / 7);
if (my.week !== week) {
  my.week = week;
  my.done = [];
}

const whose = (i) => my.people[(i + week) % my.people.length];

function draw() {
  color(TEAL);
  rows(
    "This week",
    my.chores.map((c, i) => ({
      text: c,
      note: whose(i),
      done: my.done.includes(i),
    })),
    (i) => {
      my.done = my.done.includes(i)
        ? my.done.filter((d) => d !== i)
        : [...my.done, i];
    },
  );
}

function onMenu() {
  menu(
    "Chores",
    [
      "Add a chore", "Add a person", "Remove a chore",
      "Remove a person",
    ],
    (i) => {
      const list = i % 2 ? my.people : my.chores;
      if (i < 2)
        return ask("", (name) => {
          if (name) list.push(name);
        });
      if (list.length > 1)
        menu("Which?", list, (k) => {
          list.splice(k, 1);
          my.done = [];
        });
    },
  );
}
