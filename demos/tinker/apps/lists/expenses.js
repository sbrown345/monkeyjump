app({
  name: "Expenses",
  about: "What you spent, by kind, this month",
  color: "#2f855a",
  icon: [
    "...##...",
    ".######.",
    "##.##...",
    ".######.",
    "...##.##",
    "...##.##",
    ".######.",
    "...##...",
  ],
});

const KINDS = ["Food", "Travel", "Home", "Fun", "Other"],
  COLORS = [ORANGE, BLUE, TEAL, PINK, GRAY];
const { month } = dateOf(today());
const my = keep({ month: 0, spent: [], last: 0 });
if (my.month !== month) {
  my.last = sum(my.spent);
  my.month = month;
  my.spent = [0, 0, 0, 0, 0];
}

function draw() {
  const total = sum(my.spent);
  color(GREEN);
  if (pages(2) === 1) {
    let from = 0;
    KINDS.forEach((k, i) => {
      const part = total ? (my.spent[i] / total) * 360 : 0;
      color(COLORS[i]);
      arc(W / 2, H / 2, W * 0.44, from, from + part, W * 0.06);
      from += part;
      text(`${k} ${my.spent[i]}`, W / 2, H * (0.26 + i * 0.12), SMALL);
    });
    return;
  }
  card(
    "This month",
    total,
    my.last ? `Last month ${my.last}` : "Whole amounts are enough",
  );
  buttons(["Add"], () =>
    menu("What for?", KINDS, (i) =>
      askNumber(KINDS[i], 10, 1, 5000, (n) => {
        my.spent[i] += n;
      }),
    ),
  );
}
