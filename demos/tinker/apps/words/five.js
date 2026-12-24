app({
  name: "Five",
  about: "Guess the word of five letters in six tries",
  color: "#538d4e",
  icon: [
    "########",
    "#.#.#..#",
    "########",
    "#.#.#..#",
    "########",
    "#.#.#..#",
    "########",
    "........",
  ],
});

const WORDS =
  "about above actor adult again agree alarm album alone angle apple beach begin black blood board brain bread bring brown build candy chair cheap chest child clean clock cloud coast cream crowd dance dream dress drink drive eagle earth early event fancy field fight flame floor focus fresh fruit ghost giant glass grace grape grass green happy heart horse hotel house image juice knife laugh lemon light lucky lunch magic maple metal money month mouse music night noise north ocean olive onion orbit paint panel paper party peace phone piano pilot pizza place plant plate point power proud queen quick quiet radio river robot rough round salad scale shade shape sheep shine shirt skill sleep smile snake solid sound south space spoon sport stage start steam stone storm story sugar sweet table taste thank tiger toast tooth tower train trick truth uncle under union value video visit voice waste watch water wheat wheel white woman world youth zebra".split(
    " ",
  );
const my = keep({ won: 0, played: 0 });
let word, tries, typed, known, ended;
restart();

function restart() {
  word = pick(WORDS);
  tries = [];
  typed = "";
  known = {};
  ended = false;
}

// 3 in its place, 2 elsewhere in the word, 1 not in it.
function marks(guess) {
  const left = word.split(""),
    out = [1, 1, 1, 1, 1];
  for (let i = 0; i < 5; i++)
    if (guess[i] === word[i]) {
      out[i] = 3;
      left[i] = "";
    }
  for (let i = 0; i < 5; i++) {
    const at = out[i] === 3 ? -1 : left.indexOf(guess[i]);
    if (at >= 0) {
      out[i] = 2;
      left[at] = "";
    }
  }
  return out;
}

function draw() {
  const colors = ["#2a2d35", "#4a4f5a", "#b59f3b", "#538d4e"],
    size = W * 0.085,
    from = Math.max(0, tries.length - 3);
  for (let r = 0; r < 4; r++) {
    const t = tries[from + r],
      shown = t ? t.word : from + r === tries.length ? typed : "";
    for (let i = 0; i < 5; i++) {
      color(colors[t ? t.marks[i] : 0]);
      rect(
        W / 2 + (i - 2.5) * size,
        H * 0.09 + r * size,
        size - 3,
        size - 3,
        4,
      );
      if (!shown[i]) continue;
      color(WHITE);
      text(
        shown[i].toUpperCase(),
        W / 2 + (i - 2) * size,
        H * 0.09 + (r + 0.5) * size,
        TINY,
      );
    }
  }
  color("#538d4e");
  if (!ended) return letters(type, known);
  text(word.toUpperCase(), W / 2, H * 0.57, MEDIUM);
  buttons(["Again"], restart);
}

function type(key) {
  if (key === ">") enter();
  else if (key === "<") typed = typed.slice(0, -1);
  else if (typed.length < 5) typed += key;
}

function enter() {
  if (typed.length < 5) return;
  const t = { word: typed, marks: marks(typed) };
  tries.push(t);
  for (const mark of [1, 2, 3])
    for (let i = 0; i < 5; i++)
      if (t.marks[i] === mark && known[typed[i]] !== GREEN)
        known[typed[i]] = ["", "#1c1e23", YELLOW, GREEN][mark];
  ended = typed === word || tries.length === 6;
  if (ended) {
    my.played++;
    if (typed === word) my.won++;
    toast(
      `${typed === word ? "Got it!" : "Next time"} ${my.won} of ${my.played}`,
    );
  }
  typed = "";
}
