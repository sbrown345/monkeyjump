import type { Read, VerifySpec } from "../../src/tools/verify-run.ts";

const X = 1, O = 2, DRAW = 3;
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const CELLS = [[145, 155], [233, 155], [310, 155], [145, 235], [233, 235], [310, 235], [145, 305], [233, 305], [310, 305]];

const board = (read: Read, watch: number) => read(`${watch}: view.mBoard`) as number[];
const count = (cells: number[], who: number) => cells.filter((c) => c === who).length;
const winners = (cells: number[]) => [X, O].filter((who) => LINES.some((l) => l.every((i) => cells[i] === who)));

export default {
  peers: 1,
  setup: "press enter; wait 500ms; 2: press down; wait 1500ms",
  actions: [
    ...CELLS.flatMap(([x, y]) => [`tap ${x} ${y}`, `2: tap ${x} ${y}`]),
    "press enter", "press up", "2: press down", "2: press enter", "wait 100ms", "wait 1s",
  ],
  invariants: {
    "the players take turns": (read) => {
      const cells = board(read, 1);
      const ahead = count(cells, X) - count(cells, O);
      return (read("1: view.mRound") as number) % 2 === 0 ? ahead === 0 || ahead === 1 : ahead === 0 || ahead === -1;
    },
    "the side to move is the one behind": (read) => {
      const cells = board(read, 1);
      const starter = (read("1: view.mRound") as number) % 2 === 0 ? X : O;
      const level = count(cells, X) === count(cells, O);
      return read("1: view.mTurn") === (level ? starter : X + O - starter);
    },
    "the winner is the one on the board": (read) => {
      const cells = board(read, 1);
      const won = winners(cells);
      return won.length < 2 && read("1: view.mWinner") === (won[0] ?? (cells.includes(0) ? 0 : DRAW));
    },
    "O sees no move X's watch doesn't have": (read) =>
      read("1: view.mRound") !== read("2: view.mRound") || board(read, 2).every((c, i) => c === 0 || c === board(read, 1)[i]),
    "the cursor stays on an empty cell": (read) =>
      [1, 2].every((w) => !board(read, w).includes(0) || board(read, w)[read(`${w}: view.mCursor`) as number] === 0),
  },
} satisfies VerifySpec;
