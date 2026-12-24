app({
  name: "Convert",
  about: "Miles, pounds, Fahrenheit, cups and more",
  color: "#38b2ac",
  icon: [
    "...#....",
    "...##...",
    "#######.",
    "...##...",
    "....#...",
    ".#######",
    "....#...",
    "...#....",
  ],
});

const KINDS = [
  ["km", "miles", 0.621371],
  ["m", "feet", 3.28084],
  ["cm", "inches", 0.393701],
  ["kg", "pounds", 2.20462],
  ["litres", "US gallons", 0.264172],
  ["ml", "US cups", 0.00422675],
  ["°C", "°F", 1.8],
];
const my = keep({ kind: 0, value: 10, back: false });

function draw() {
  const [a, b, rate] = KINDS[my.kind],
    extra = my.kind === 6 ? 32 : 0;
  const out = my.back
    ? (my.value - extra) / rate
    : my.value * rate + extra;
  color(TEAL);
  card(
    `${my.value} ${my.back ? b : a}`,
    out.toFixed(Math.abs(out) < 10 ? 2 : 1),
    my.back ? a : b,
  );
  buttons(["What", "Swap", "Value"], (i) => {
    if (i === 0)
      menu(
        "Convert",
        KINDS.map((k) => `${k[0]} and ${k[1]}`),
        (k) => {
          my.kind = k;
        },
      );
    if (i === 1) my.back = !my.back;
    if (i === 2)
      askNumber(my.back ? b : a, my.value, -50, 2000, (n) => {
        my.value = n;
      });
  });
}
