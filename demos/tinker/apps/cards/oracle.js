app({
  name: "Oracle",
  about: "Think of a question and ask",
  color: "#44337a",
  icon: [
    "..####..",
    ".######.",
    "###..###",
    "##.##.##",
    "###..###",
    "##.##.##",
    ".##..##.",
    "..####..",
  ],
});

const ANSWERS = [
  "Yes", "No", "Certainly", "Ask again later", "Don't count on it",
  "Without a doubt", "Very doubtful", "Signs point to yes",
  "Better not tell you now", "Most likely", "My sources say no",
  "Sleep on it",
];
let said = "",
  thinking = false;

function draw() {
  color("#1b1433");
  circle(W / 2, H / 2, W * 0.46);
  color(PURPLE);
  ring(W / 2, H / 2, W * 0.36, 3);
  color(WHITE);
  paragraph(
    thinking ? "…" : said || "Think of a question, then tap",
    W * 0.22,
    H * 0.3,
    W * 0.56,
    H * 0.4,
    MEDIUM,
  );
}

function onTap() {
  if (thinking) return;
  thinking = true;
  vibrate([60, 120, 60, 120, 60]);
  setTimeout(() => {
    thinking = false;
    said = pick(ANSWERS);
  }, 1200);
}

function onButton(name) {
  if (name === "start") onTap();
}
