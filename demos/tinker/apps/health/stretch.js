app({
  name: "Stretch",
  about: "Eight stretches of 30 seconds, one after the other",
  color: "#b794f4",
  icon: [
    "...##...",
    "...##...",
    "########",
    "...##...",
    "...##...",
    "..#..#..",
    ".#....#.",
    "#......#",
  ],
});

const MOVES = [
  "Neck, left and right", "Roll your shoulders", "Arms up high",
  "Twist your back", "Touch your toes", "Left thigh", "Right thigh",
  "Calves",
];
const EACH = 30;
const my = keep({ days: 0, last: 0 });
let began = 0,
  at = -1;

function draw() {
  color(PURPLE);
  if (!began) {
    card("Stretch", "4 min", `Done on ${my.days} days`);
    return buttons(["Start"], () => {
      began = now();
      at = -1;
    });
  }
  const gone = (now() - began) / 1000,
    step = Math.floor(gone / EACH);
  if (step >= MOVES.length) return finish();
  if (step !== at) {
    at = step;
    vibrate([200, 100, 200]);
  }
  gauge((gone % EACH) / EACH);
  card(
    `${step + 1} of ${MOVES.length}`,
    Math.ceil(EACH - (gone % EACH)),
    MOVES[step],
  );
  buttons(["Stop", "Skip"], (i) => {
    if (i) began -= (EACH - (gone % EACH)) * 1000;
    else began = 0;
  });
  refresh(250);
}

function finish() {
  began = 0;
  if (my.last !== today()) {
    my.days++;
    my.last = today();
  }
  beep(2);
  toast("Well done");
  refresh(100);
}
