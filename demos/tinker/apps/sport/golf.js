app({
  name: "Golf",
  about: "A scorecard for 18 holes, against par",
  color: "#2f9e44",
  icon: [
    "..#.....",
    "..###...",
    "..####..",
    "..###...",
    "..#.....",
    "..#.....",
    ".####...",
    "######..",
  ],
});

const my = keep({
  par: Array(18).fill(4),
  strokes: Array(18).fill(0),
  hole: 0,
});

const played = () => range(18).filter((i) => my.strokes[i] > 0);
const against = () =>
  sum(played().map((i) => my.strokes[i] - my.par[i]));
const signed = (n) => (n > 0 ? `+${n}` : n === 0 ? "level" : String(n));

function draw() {
  color(GREEN);
  if (pages(2) === 1)
    return rows(
      `${sum(my.strokes)} (${signed(against())})`,
      range(18).map((i) => ({
        text: `Hole ${i + 1}`,
        note: my.strokes[i]
          ? `${my.strokes[i]}, par ${my.par[i]}`
          : `Par ${my.par[i]}`,
      })),
      (i) => {
        my.hole = i;
        toast(`Hole ${i + 1}`);
      },
    );
  const { hole } = my;
  card(
    `Hole ${hole + 1}, par ${my.par[hole]}`,
    my.strokes[hole],
    `${signed(against())} after ${played().length}`,
  );
  buttons(["-", "Next", "+"], (i) => {
    if (i === 1) {
      my.hole = (hole + 1) % 18;
      return;
    }
    my.strokes[hole] = Math.max(0, my.strokes[hole] + (i ? 1 : -1));
  });
}

function onMenu() {
  menu("Golf", ["Par of this hole", "New round"], (i) => {
    if (i === 0)
      askNumber("Par", my.par[my.hole], 3, 5, (n) => {
        my.par[my.hole] = n;
      });
    else
      confirm("Clear the card?", () => {
        my.strokes.fill(0);
        my.hole = 0;
      });
  });
}
