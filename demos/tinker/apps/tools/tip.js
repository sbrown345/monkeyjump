app({
  name: "Tip",
  about: "Splits a bill, with the tip",
  color: "#68d391",
  icon: [
    "########",
    "#......#",
    "#.####.#",
    "#......#",
    "#.####.#",
    "#......#",
    "#.#.#.##",
    "##.#.#.#",
  ],
});

const my = keep({ bill: 40, tip: 10, people: 2 });

function draw() {
  const total = my.bill * (1 + my.tip / 100);
  color(GREEN);
  rows(
    "Tip",
    [
      {
        text: `${(total / my.people).toFixed(2)} each`,
        note: `${my.people} people`,
      },
      {
        text: `Bill ${my.bill.toFixed(2)}`,
        note: `${total.toFixed(2)} with the tip`,
      },
      { text: `Tip ${my.tip}%`, note: (total - my.bill).toFixed(2) },
    ],
    (i) => {
      if (i === 1)
        askNumber("Bill", my.bill, 0, 5000, (n) =>
          askNumber("And the pennies", 0, 0, 99, (p) => {
            my.bill = n + p / 100;
          }),
        );
      if (i === 2)
        askNumber("Tip %", my.tip, 0, 40, (n) => {
          my.tip = n;
        });
      if (i === 0)
        askNumber("People", my.people, 1, 30, (n) => {
          my.people = n;
        });
    },
  );
}
