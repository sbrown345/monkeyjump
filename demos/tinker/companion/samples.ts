import game2048 from "../apps/2048.js" with { type: "text" };
import lightsOut from "../apps/lights-out.js" with { type: "text" };
import notes from "../apps/notes.js" with { type: "text" };
import tally from "../apps/tally.js" with { type: "text" };
import ticTacToe from "../apps/tic-tac-toe.js" with { type: "text" };
import timer from "../apps/timer.js" with { type: "text" };

export const SAMPLES = [notes, ticTacToe, game2048, timer, tally, lightsOut];

export const NEW_APP = `app({ name: "Dice", color: "#e4572e", icon: ["########", "#......#", "#.#....#", "#......#", "#....#.#", "#......#", "########"] });

let value = 1;

function draw() {
  text(value, W / 2, H / 2, HUGE);
  text("Tap to roll", W / 2, H * 0.75, SMALL);
}

function onTap(x, y) {
  value = random(6) + 1;
  vibrate(50);
}

function onButton(name) {
  if (name === "start") onTap(0, 0);
}
`;
