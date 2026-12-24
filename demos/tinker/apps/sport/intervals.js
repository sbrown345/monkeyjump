app({
  name: "Intervals",
  about: "Work and rest by turns, such as Tabata",
  color: "#f6993f",
  icon: [
    "##......",
    "##..##..",
    "##..##..",
    "##..##..",
    "##..##.#",
    "##..##.#",
    "##..##.#",
    "########",
  ],
});

const my = keep({ work: 20, rest: 10, rounds: 8, done: 0 });
let began = 0,
  stage = -1;

function draw() {
  const each = my.work + my.rest;
  color(ORANGE);
  if (!began) {
    card(
      "Intervals",
      `${my.work}/${my.rest}`,
      `${my.rounds} rounds, ${duration(each * my.rounds)}`,
    );
    return buttons(["Set", "Start"], (i) => {
      if (i) {
        began = now() + 3000;
        stage = -1;
      } else set();
    });
  }
  const gone = (now() - began) / 1000;
  if (gone < 0) {
    card("Get ready", Math.ceil(-gone), "");
    return refresh(200);
  }
  const round = Math.floor(gone / each),
    part = gone % each,
    working = part < my.work;
  if (round >= my.rounds) {
    began = 0;
    my.done++;
    vibrate(1000);
    toast(`Done! Workout ${my.done}`);
    return refresh(50);
  }
  const now_ = round * 2 + (working ? 0 : 1);
  if (now_ !== stage) {
    stage = now_;
    vibrate(working ? 500 : 200);
    beep(working ? 1 : 0);
  }
  clear(working ? "#4a1f0a" : "#0d2c40");
  color(working ? ORANGE : BLUE);
  const left = working ? my.work - part : each - part;
  gauge(left / (working ? my.work : my.rest));
  card(
    working ? "Work" : "Rest",
    Math.ceil(left),
    `Round ${round + 1} of ${my.rounds}`,
  );
  buttons(["Stop"], () => {
    began = 0;
  });
  refresh(200);
}

function set() {
  askNumber(
    "Work, seconds",
    my.work,
    5,
    600,
    (work) =>
      askNumber(
        "Rest, seconds",
        my.rest,
        5,
        600,
        (rest) =>
          askNumber("Rounds", my.rounds, 1, 50, (rounds) => {
            my.work = work;
            my.rest = rest;
            my.rounds = rounds;
          }),
        5,
      ),
    5,
  );
}
