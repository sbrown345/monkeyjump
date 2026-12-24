app({
  name: "Hangman",
  about: "Guess the word letter by letter",
  color: "#a0aec0",
  icon: [
    "#####...",
    "#...#...",
    "#..###..",
    "#...#...",
    "#..###..",
    "#..#.#..",
    "#.......",
    "######..",
  ],
});

const WORDS =
  "airport balloon biscuit blanket bicycle camera captain castle chimney compass curtain diamond dolphin elephant engine feather garden giraffe guitar hammer harbour holiday island jacket journey kitchen ladder lantern library lobster machine mermaid mirror monkey mountain mushroom mystery necklace orchestra painter penguin picture pirate planet popcorn pyramid rainbow rocket sandwich scarecrow shadow squirrel station sunflower teacher thunder tractor treasure trumpet umbrella village volcano whisper window wizard".split(
    " ",
  );
const my = keep({ won: 0 });
let word, tried, misses, known;
restart();

function restart() {
  word = pick(WORDS);
  tried = [];
  misses = 0;
  known = {};
}

const found = () => word.split("").every((c) => tried.includes(c));

function draw() {
  color(RED);
  for (let i = 0; i < 7; i++)
    if (i < misses) circle(W * (0.32 + i * 0.06), H * 0.13, W * 0.018);
    else ring(W * (0.32 + i * 0.06), H * 0.13, W * 0.018, 2);
  const over = misses >= 7 || found();
  color(WHITE);
  text(
    word
      .split("")
      .map((c) => (over || tried.includes(c) ? c.toUpperCase() : "_"))
      .join(" "),
    W / 2,
    H * 0.28,
    word.length > 8 ? SMALL : MEDIUM,
  );
  if (over) {
    text(
      found() ? `You got it! ${my.won} so far` : "Out of guesses",
      W / 2,
      H * 0.46,
      SMALL,
    );
    color(BLUE);
    return buttons(["Again"], restart);
  }
  letters(guess, known, false);
}

function guess(c) {
  if (c === "<" || c === ">" || tried.includes(c)) return;
  tried.push(c);
  known[c] = word.includes(c) ? GREEN : "#1c1e23";
  if (!word.includes(c)) {
    misses++;
    vibrate(80);
  }
  if (found()) my.won++;
}
