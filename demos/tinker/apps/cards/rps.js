app({
  name: "Rock",
  about: "Rock, paper, scissors. It learns what you tend to play",
  color: "#718096",
  icon: [
    ".######.",
    ".#.#.#.#",
    ".#.#.#.#",
    ".#######",
    "##.....#",
    "#......#",
    ".#....#.",
    "..####..",
  ],
});

const NAMES = ["Rock", "Paper", "Scissors"];
const my = keep({ won: 0, lost: 0, drawn: 0 });
// How often you played each after each: after[last][next].
let after = [
    [1, 1, 1],
    [1, 1, 1],
    [1, 1, 1],
  ],
  last = -1,
  said = "What do you play?";

function draw() {
  color(TEAL);
  choices(`${said}\n${my.won} won, ${my.lost} lost`, NAMES, (mine) => {
    let guess = random(3);
    if (last >= 0) {
      const seen = after[last],
        most = Math.max(seen[0], seen[1], seen[2]);
      guess = seen.indexOf(most);
      seen[mine]++;
    }
    last = mine;
    const theirs = (guess + 1) % 3,
      result = (mine - theirs + 3) % 3;
    if (result === 1) my.won++;
    else if (result === 2) my.lost++;
    else my.drawn++;
    said = `${NAMES[theirs]}! ${["A draw", "You win", "You lose"][result]}`;
    vibrate(result === 2 ? 200 : 60);
  });
}
