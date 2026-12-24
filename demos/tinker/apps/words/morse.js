app({
  name: "Morse",
  about: "Tap for a dot, hold back for a letter: learn Morse both ways",
  color: "#718096",
  icon: [
    "........",
    "#.###.#.",
    "#.###.#.",
    "........",
    "###.#...",
    "###.#...",
    "........",
    "#.#.#...",
  ],
});

const CODE = {
  A: ".-",
  B: "-...",
  C: "-.-.",
  D: "-..",
  E: ".",
  F: "..-.",
  G: "--.",
  H: "....",
  I: "..",
  J: ".---",
  K: "-.-",
  L: ".-..",
  M: "--",
  N: "-.",
  O: "---",
  P: ".--.",
  Q: "--.-",
  R: ".-.",
  S: "...",
  T: "-",
  U: "..-",
  V: "...-",
  W: ".--",
  X: "-..-",
  Y: "-.--",
  Z: "--..",
};
const LETTERS = Object.keys(CODE);
let typed = "",
  said = "",
  letter = pick(LETTERS),
  right = 0;

function draw() {
  const page = pages(3);
  if (page === 0) {
    color(TEAL);
    card(
      `Send ${letter}`,
      typed.split("").join(" ") || "?",
      right
        ? `${right} right in a row`
        : CODE[letter].split("").join(" "),
    );
    return buttons([".", "-"], (i) => {
      typed += i ? "-" : ".";
      tone(700, i ? 240 : 80);
      if (typed.length < CODE[letter].length) return;
      if (typed === CODE[letter]) right++;
      else {
        right = 0;
        toast(`${letter} is ${CODE[letter]}`);
      }
      typed = "";
      letter = pick(LETTERS);
    });
  }
  if (page === 1) {
    color(ORANGE);
    card("Buzz a message", said || "SOS", "Feel it on your wrist");
    return buttons(["Write", "Buzz"], (i) => {
      if (i) buzz(said || "SOS");
      else
        ask(said, (t) => {
          said = t.toUpperCase();
        });
    });
  }
  color(WHITE);
  LETTERS.forEach((l, i) =>
    text(
      `${l} ${CODE[l]}`,
      W * (0.27 + (i % 3) * 0.23),
      H * (0.14 + Math.floor(i / 3) * 0.085),
      TINY,
    ),
  );
}

// A dot lasts 100 ms, a dash three times that. The watch takes 8 beats
// at once, so it goes letter by letter.
function buzz(words) {
  let wait = 0;
  for (const l of words.split("")) {
    const beats = [];
    for (const c of (CODE[l] ?? "").split(""))
      beats.push(c === "." ? 100 : 300, 100);
    if (beats.length) setTimeout(() => vibrate(beats), wait + 50);
    wait += sum(beats) + 300;
    if (wait > 9000) return;
  }
}
