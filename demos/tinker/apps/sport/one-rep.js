app({
  name: "One rep",
  about: "How much you could lift once, from a set you did",
  color: "#9b2c2c",
  icon: [
    "##....##",
    "##....##",
    "########",
    "##....##",
    "##....##",
    "..#..#..",
    "..#..#..",
    ".##..##.",
  ],
});

const my = keep({ kg: 60, reps: 8 });

function draw() {
  // Epley's formula.
  const most = my.reps === 1 ? my.kg : my.kg * (1 + my.reps / 30);
  color(RED);
  if (pages(2) === 1)
    return rows(
      `Of ${Math.round(most)} kg`,
      [95, 90, 85, 80, 75, 70, 65, 60, 50].map((p) => ({
        text: `${Math.round((most * p) / 100)} kg`,
        note: `${p}%`,
      })),
    );
  card(
    "One rep",
    `${Math.round(most)} kg`,
    `from ${my.reps} × ${my.kg} kg`,
  );
  buttons(["Weight", "Reps"], (i) => {
    if (i)
      askNumber("How many times", my.reps, 1, 20, (n) => {
        my.reps = n;
      });
    else
      askNumber(
        "Weight in kg",
        my.kg,
        1,
        500,
        (n) => {
          my.kg = n;
        },
        2.5,
      );
  });
}
