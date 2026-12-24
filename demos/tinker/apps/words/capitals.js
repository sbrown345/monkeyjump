app({
  name: "Capitals",
  about:
    "Which city is the capital? It asks more often what you get wrong",
  color: "#38b2ac",
  icon: [
    "...##...",
    "..####..",
    ".######.",
    "########",
    ".#.##.#.",
    ".#.##.#.",
    ".#.##.#.",
    "########",
  ],
});

const LIST =
  "Argentina:Buenos Aires,Australia:Canberra,Austria:Vienna,Brazil:Brasília,Canada:Ottawa,Chile:Santiago,China:Beijing,Colombia:Bogotá,Cuba:Havana,Denmark:Copenhagen,Egypt:Cairo,Finland:Helsinki,France:Paris,Germany:Berlin,Greece:Athens,Hungary:Budapest,Iceland:Reykjavik,India:New Delhi,Indonesia:Jakarta,Ireland:Dublin,Italy:Rome,Japan:Tokyo,Kenya:Nairobi,Mexico:Mexico City,Morocco:Rabat,Nepal:Kathmandu,Netherlands:Amsterdam,New Zealand:Wellington,Norway:Oslo,Peru:Lima,Poland:Warsaw,Portugal:Lisbon,South Korea:Seoul,Spain:Madrid,Sweden:Stockholm,Switzerland:Bern,Thailand:Bangkok,Turkey:Ankara,Ukraine:Kyiv,Vietnam:Hanoi"
    .split(",")
    .map((c) => c.split(":"));
const my = keep({ hard: [], right: 0, asked: 0 });
let at, options;
next();

function next() {
  at =
    my.hard.length && random(3) === 0
      ? pick(my.hard)
      : random(LIST.length);
  const others = shuffle(
    range(LIST.length).filter((i) => i !== at),
  ).slice(0, 3);
  options = shuffle([at, ...others]);
}

function draw() {
  color(TEAL);
  choices(
    `${LIST[at][0]}\n${my.right} of ${my.asked}`,
    options.map((i) => LIST[i][1]),
    (i) => {
      my.asked++;
      my.hard = my.hard.filter((h) => h !== at);
      if (options[i] === at) {
        my.right++;
        vibrate(60);
      } else {
        my.hard.push(at);
        toast(LIST[at][1]);
      }
      next();
    },
  );
}
