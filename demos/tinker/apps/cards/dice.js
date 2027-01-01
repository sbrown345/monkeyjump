app({
  name: "Dice",
  about: "Rolls any dice you like, from D4 to D100",
  color: "#e4572e",
  icon: [
    "########",
    "#......#",
    "#.#..#.#",
    "#......#",
    "#......#",
    "#.#..#.#",
    "#......#",
    "########",
  ],
});

const KINDS = [4, 6, 8, 10, 12, 20, 100];
const my = keep({ sides: 6, count: 2, log: [] });

function draw() {
  const page = pages(2),
    last = my.log[0];
  color(ORANGE);
  if (page === 1)
    return rows(
      "Last rolls",
      my.log.map((r) => ({
        text: r.total,
        note: r.dice.length > 5 ? r.kind : `${r.kind}: ${r.dice.join(" ")}`,
      })),
    );
  card(
    `${my.count}D${my.sides}`,
    last ? last.total : "?",
    last && last.dice.length > 1
      ? last.dice.join(last.dice.length > 5 ? " " : " + ")
      : "",
  );
  buttons(["Set", "Roll"], (i) => (i ? roll() : choose()));
}

function roll() {
  const dice = range(my.count).map(() => 1 + random(my.sides));
  my.log = [
    { kind: `${my.count}D${my.sides}`, total: sum(dice), dice },
    ...my.log,
  ].slice(0, 12);
  vibrate([40, 40, 40]);
}

function choose() {
  menu(
    "Which die?",
    KINDS.map((k) => `D${k}`),
    (i) => {
      my.sides = KINDS[i];
      askNumber("How many?", my.count, 1, 10, (n) => {
        my.count = n;
      });
    },
  );
}
