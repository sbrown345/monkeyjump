app({
  name: "Metronome",
  about: "Beats by sound or on your wrist, and tap to find the tempo",
  color: "#805ad5",
  icon: [
    "...##...",
    "...##.#.",
    "..#..#..",
    "..#.##..",
    ".#.#..#.",
    ".##...#.",
    "#......#",
    "########",
  ],
});

const my = keep({ bpm: 90, bar: 4, sound: false });
let id = 0,
  beat = 0,
  taps = [];

function draw() {
  color(PURPLE);
  for (let i = 0; i < my.bar; i++) {
    color(id && i === beat ? WHITE : "#3d2f5c");
    circle(
      W / 2 + (i - (my.bar - 1) / 2) * W * 0.085,
      H * 0.7,
      W * (i ? 0.02 : 0.028),
    );
  }
  color(PURPLE);
  text(id ? "Running" : "Metronome", W / 2, H * 0.17, SMALL);
  color(WHITE);
  text(my.bpm, W / 2, H * 0.38, HUGE);
  color(GRAY);
  text(
    `beats a minute, ${my.sound ? "sound" : "buzz"}`,
    W / 2,
    H * 0.57,
    TINY,
  );
  color(PURPLE);
  button(
    id ? "Stop" : "Start",
    W * 0.31,
    H * 0.77,
    W * 0.38,
    H * 0.13,
    toggle,
  );
}

function tick() {
  beat = (beat + 1) % my.bar;
  if (my.sound) tone(beat ? 880 : 1320, 40);
  else vibrate(beat ? 30 : 70);
}

function toggle() {
  clearInterval(id);
  id = id ? 0 : setInterval(tick, Math.round(60000 / my.bpm));
  beat = my.bar - 1;
}

function tempo(bpm) {
  my.bpm = clamp(bpm, 30, 240);
  if (id) {
    toggle();
    toggle();
  }
}

function onTap() {
  if (taps.length && now() - taps[taps.length - 1] > 2500) taps = [];
  taps = [...taps, now()].slice(-6);
  if (taps.length > 2)
    tempo(
      Math.round(
        (60000 * (taps.length - 1)) / (taps[taps.length - 1] - taps[0]),
      ),
    );
}

function onButton(name) {
  if (name === "start") toggle();
  else tempo(my.bpm + (name === "up" ? 2 : -2));
}
function onMenu() {
  menu(
    "Metronome",
    ["Sound or buzz", "Beats in a bar", "Tempo"],
    (i) => {
      if (i === 0) my.sound = !my.sound;
      if (i === 1)
        askNumber("Beats", my.bar, 1, 8, (n) => {
          my.bar = n;
        });
      if (i === 2) askNumber("Beats a minute", my.bpm, 30, 240, tempo);
    },
  );
}
