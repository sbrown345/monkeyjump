app({
  name: "Anagram",
  about: "Put the letters back in order",
  color: "#ecc94b",
  icon: [
    "...##...",
    "..#..#..",
    ".#....#.",
    ".######.",
    ".#....#.",
    "........",
    "#..##..#",
    ".##..##.",
  ],
});

const WORDS =
  "bridge candle circus coffee cookie desert doctor dragon flower forest friend frozen galaxy guitar helmet hunter jungle laptop legend magnet market meadow narrow needle orange oxygen palace parrot pencil pepper pillow planet pocket puzzle rabbit rocket school silver spider spring stream summer sunset temple ticket tomato travel tunnel turtle velvet violin winter wizard yellow".split(
    " ",
  );
const my = keep({ solved: 0 });
let word, letters, used;
next();

function next() {
  word = pick(WORDS);
  letters = word.split("");
  do {
    shuffle(letters);
  } while (letters.join("") === word);
  used = [];
}

const typed = () => used.map((i) => letters[i]).join("");

function draw() {
  color(GRAY);
  text(`${my.solved} solved`, W / 2, H * 0.12, TINY);
  color(WHITE);
  text(
    range(6)
      .map((i) => (typed()[i] ?? "_").toUpperCase())
      .join(" "),
    W / 2,
    H * 0.25,
    LARGE,
  );
  letters.forEach((c, i) => {
    color(used.includes(i) ? "#2a2d35" : YELLOW);
    button(
      c.toUpperCase(),
      W * (0.24 + (i % 3) * 0.18),
      H * (0.37 + Math.floor(i / 3) * 0.165),
      W * 0.16,
      H * 0.15,
      () => add(i),
      MEDIUM,
    );
  });
  color("#4a4f5a");
  buttons(["Skip", "Undo"], (i) => {
    if (i) used.pop();
    else {
      toast(word);
      next();
    }
  });
}

function add(i) {
  if (used.includes(i)) return;
  used.push(i);
  if (used.length < 6) return;
  if (WORDS.includes(typed())) {
    my.solved++;
    vibrate(200);
    toast("Yes!");
    next();
  } else {
    used = [];
    toast("Not a word I know");
  }
}
