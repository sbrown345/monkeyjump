app({
  name: "Days since",
  about: "Days without something, or since something happened",
  color: "#9ae6b4",
  icon: [
    "##.##.##",
    "........",
    "########",
    "#......#",
    "#.##.#.#",
    "#.##.#.#",
    "#......#",
    "########",
  ],
});

const my = keep({
  things: [{ name: "Smoking", from: today(), best: 0 }],
});

function draw() {
  const at = pages(Math.max(1, my.things.length)),
    t = my.things[at];
  color(GREEN);
  if (!t) {
    card("Days since", "?", "Hold Up to add one");
    return buttons(["Add"], add);
  }
  const days = today() - t.from;
  card(
    t.name,
    days,
    `${days === 1 ? "day" : "days"} · longest ${Math.max(days, t.best)}`,
  );
  buttons(["Again", "More"], (i) => {
    if (i) return onMenu();
    confirm(`${t.name}: start again?`, () => {
      t.best = Math.max(t.best, days);
      t.from = today();
    });
  });
}

function add() {
  ask("", (name) => {
    if (name) my.things.push({ name, from: today(), best: 0 });
  });
}

function onMenu() {
  menu(
    "Days since",
    ["Add another", "Began earlier", "Remove one"],
    (i) => {
      if (i === 0) return add();
      menu(
        "Which?",
        my.things.map((t) => t.name),
        (k) => {
          if (i === 2) my.things.splice(k, 1);
          else
            askNumber(
              "Days ago",
              today() - my.things[k].from,
              0,
              5000,
              (n) => {
                my.things[k].from = today() - n;
              },
            );
        },
      );
    },
  );
}
