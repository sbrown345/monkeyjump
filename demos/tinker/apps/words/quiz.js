app({
  name: "Quiz",
  about: "Ten questions of general knowledge",
  color: "#4299e1",
  icon: [
    "..####..",
    ".##..##.",
    ".....##.",
    "....##..",
    "...##...",
    "...##...",
    "........",
    "...##...",
  ],
});

// The right answer comes first here, and the app mixes them.
const QUESTIONS = [
  [
    "Which planet has the most mass?", "Jupiter", "Saturn", "Earth",
    "Neptune",
  ],
  ["How many sides has a hexagon?", "6", "5", "7", "8"],
  [
    "What gas do plants take in?", "Carbon dioxide", "Oxygen", "Helium",
    "Neon",
  ],
  [
    "Who painted the Mona Lisa?", "Leonardo", "Monet", "Picasso",
    "Rembrandt",
  ],
  [
    "What is the longest bone?", "Thigh bone", "Shin bone", "Upper arm",
    "Spine",
  ],
  [
    "In which year did people first land on the Moon?", "1969", "1959",
    "1972", "1981",
  ],
  [
    "Which metal is liquid at room temperature?", "Mercury", "Lead",
    "Tin", "Zinc",
  ],
  ["How many hearts has an octopus?", "3", "1", "2", "8"],
  [
    "What is the largest ocean?", "Pacific", "Atlantic", "Indian",
    "Arctic",
  ],
  ["What is the square root of 144?", "12", "14", "11", "16"],
  ["Which bird can't fly?", "Kiwi", "Swift", "Heron", "Crow"],
  [
    "What does a barometer measure?", "Air pressure", "Speed",
    "Humidity", "Height",
  ],
  ["Which is a prime number?", "31", "27", "33", "39"],
  [
    "What is the hardest natural material?", "Diamond", "Quartz",
    "Steel", "Granite",
  ],
  ["Who wrote Hamlet?", "Shakespeare", "Dickens", "Homer", "Austen"],
  ["How many strings has a violin?", "4", "5", "6", "3"],
  ["What is the chemical sign for gold?", "Au", "Go", "Ag", "Gd"],
  ["Which animal is a mammal?", "Dolphin", "Shark", "Penguin", "Frog"],
  ["How many minutes are in a day?", "1440", "1240", "3600", "960"],
  [
    "Which continent is the driest?", "Antarctica", "Africa",
    "Australia", "Asia",
  ],
  ["What do bees make?", "Honey", "Silk", "Milk", "Resin"],
  [
    "Which colour has the longest wavelength?", "Red", "Blue", "Green",
    "Violet",
  ],
  ["How many bits are in a byte?", "8", "4", "16", "10"],
  ["Which river is in Egypt?", "Nile", "Amazon", "Danube", "Volga"],
];
const my = keep({ best: 0 });
let left, options, score;
restart();

function restart() {
  left = shuffle(copy(QUESTIONS)).slice(0, 10);
  score = 0;
  mix();
}

function mix() {
  if (left.length) options = shuffle(left[0].slice(1));
}

function draw() {
  color(BLUE);
  if (left.length) return choices(left[0][0], options, answer);
  card("Quiz", `${score} / 10`, `Best ${my.best}`);
  buttons(["Again"], restart);
}

function answer(i) {
  const right = left[0][1];
  if (options[i] === right) {
    score++;
    vibrate(60);
    toast("Right!");
  } else toast(`It is ${right}`);
  left.shift();
  mix();
  if (!left.length) my.best = Math.max(my.best, score);
}
