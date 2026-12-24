app({
  name: "Caffeine",
  about: "How much coffee is still in you, and when you can sleep",
  color: "#a0744c",
  icon: [
    "..#.#...",
    "...#.#..",
    "........",
    "######..",
    "#######.",
    "######.#",
    "#######.",
    ".####...",
  ],
});

// Half of it is gone after about 5 hours.
const HALF_S = 5 * 3600,
  SLEEP_MG = 50;
const DRINKS = [
  ["Espresso", 65],
  ["Filter coffee", 95],
  ["Black tea", 45],
  ["Green tea", 30],
  ["Cola", 35],
  ["Energy drink", 80],
];
const my = keep({ cups: [] });

const after = (mg, s) => mg * Math.pow(2, -s / HALF_S);
let counted = 0,
  atOnce = 0;
work();

// Everything drunk so far, as if it had been one cup just now.
function work() {
  my.cups = my.cups
    .filter((c) => seconds() - c.at < 2 * 86400)
    .slice(-30);
  counted = seconds();
  atOnce = sum(my.cups.map((c) => after(c.mg, counted - c.at)));
}

function draw() {
  const now_ = after(atOnce, seconds() - counted),
    mg = Math.round(now_);
  color("#c89058");
  if (pages(2) === 1) {
    text("The next 12 hours", W / 2, H * 0.17, SMALL);
    return bars(
      range(13).map((h) => after(now_, h * 3600)),
      W * 0.15,
      H * 0.3,
      W * 0.7,
      H * 0.4,
      Math.max(100, mg),
    );
  }
  gauge(mg / 400);
  let hours = 0;
  while (hours < 48 && after(now_, hours * 3600) > SLEEP_MG) hours++;
  card(
    "Caffeine",
    `${mg} mg`,
    hours ? `Low enough in ${hours} h` : "Low enough to sleep",
  );
  buttons(["Undo", "Drink"], (i) => {
    if (!i) {
      my.cups.pop();
      return work();
    }
    menu(
      "What?",
      DRINKS.map((d) => d[0]),
      (k) => {
        my.cups.push({ at: seconds(), mg: DRINKS[k][1] });
        work();
      },
    );
  });
}
