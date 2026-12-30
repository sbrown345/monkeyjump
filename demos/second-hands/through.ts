// Plays the whole show from an empty watch by tapping: all five chapters and the ending, on Normal and on Hard, and once with every interruption and failure on the way.
// bun demos/second-hands/through.ts [prg] [folder for screenshots]
import { join } from "node:path";
import { player, spread, together } from "../playtest.ts";
import { rng } from "./synth.ts";

const [prg = join(import.meta.dir, "bin/SecondHands.prg"), folder = "", only] = process.argv.slice(2);
if (only === undefined) {
  await together(["normal", "hard", "trouble"], prg, folder);
  process.exit();
}

const TITLE = 0, READING = 1, LOADING = 2, PLAYING = 3, PAUSED = 4, RESULT = 5, STOPPED = 6, PICKING = 7;
const SONGS = ["shop", "rattle", "under", "quartz", "last"];
const LANE_X = [100, 233, 366];
// A second tap too soon after the first counts as the same one.
const TAP = "tap 233 233; wait 260ms";
const CARD_REST = "wait 1s";

const { session: s, step, read, raw, numbers, shot, expect, check, warnings } = player(prg, folder, only);
const mode = () => read("view.mMode");
const saved = (key: string) => (s.sim.storage.has(key) ? raw(`storage["${key}"]`) : undefined);
const next = rng(11);
const frameMs: number[] = [];

type Chart = { at: number[]; lane: number[]; hold: number[] };
const charts = new Map<string, Chart>();
for (const song of SONGS) for (const level of ["", "_hard"]) charts.set(song + level, await Bun.file(join(import.meta.dir, "resources/charts", `${song}${level}.json`)).json());

function pick(hard: boolean) {
  expect("the set list", mode() === PICKING);
  step(`tap 233 ${hard ? 310 : 200}; wait 400ms`);
  expect("the level that was tapped", raw("view.mHard") === hard);
}

function readOn() {
  for (let pages = 0; mode() === READING; pages++) {
    expect("the story to end", pages < 30);
    step("wait 260ms; tap 233 233");
  }
}

// Taps the notes from here to `until` ms of the song, each up to `error` ms early or late, and only those that `hits` picks.
function play(hard: boolean, { until = Infinity, error = 25, hits = (_: number) => true } = {}) {
  step("until view.mMode == 3 20s");
  const chart = charts.get(SONGS[read("view.mChapter")]! + (hard ? "_hard" : ""))!;
  const from = read("view.mGig.mT"), firstFrame = s.sim.frameCount;
  const songMs = () => s.sim.nowMs() - read("view.mGig.mStarted");
  for (const [i, at] of chart.at.entries()) {
    if (at < from + 200 || !hits(i)) continue;
    if (at > until || mode() !== PLAYING) break;
    const wait = Math.round(at + next() * error - songMs());
    if (wait > 0) step(`wait ${wait}ms`);
    const x = LANE_X[chart.lane[i]!] ?? LANE_X[1];
    step(chart.hold[i] ? `drag ${x} 385 ${x} 385 ${chart.hold[i]}ms` : `tap ${x} 385`);
  }
  if (until === Infinity && mode() === PLAYING) step("until view.mMode != 3 70s");
  frameMs.push(...s.sim.frames.filter((f) => f.n > firstFrame).map((f) => f.us / 1000));
}

function result(hard: boolean) {
  expect("the song to be won", mode() === RESULT);
  const chapter = read("view.mChapter"), score = read("view.mGig.mScore"), hits = read("view.mGig.mHits"), notes = numbers("view.mGig.mAt").length;
  console.log(`${only} chapter ${chapter + 1}: ${hits}/${notes} hit, ${read("view.mGig.mWrong")} wrong, ${score} points, health ${read("view.mGig.mHealth")}, lag ${read("view.mGig.mLag")} ms`);
  step("wait 200ms");
  shot(`chapter-${chapter + 1}`);
  const [best, percent] = numbers(`storage["${hard ? "hard" : "normal"}${chapter}"]`);
  check("the lag to be kept", saved("lag") === read("view.mGig.mLag"));
  return { chapter, score, best: best!, percent: percent! };
}

function startsTheShow() {
  step("wait 500ms");
  expect("the title", mode() === TITLE);
  step(TAP);
}

if (only !== "trouble") {
  const hard = only === "hard";
  startsTheShow();
  pick(hard);
  const bests: number[] = [];
  for (let chapter = 0; chapter < SONGS.length; chapter++) {
    expect(`chapter ${chapter + 1}`, read("view.mChapter") === chapter);
    if (chapter === 0) shot("story");
    readOn();
    play(hard);
    const { best, score } = result(hard);
    check("the score to be kept", best === score);
    check("the next chapter to open", saved("unlocked") === Math.min(chapter + 1, SONGS.length - 1));
    bests.push(best);
    step(`${CARD_REST}; ${TAP}`);
  }
  if (mode() === READING) shot("ending");
  readOn();
  expect("the title after the ending", mode() === TITLE && read("view.mChapter") === 0);
  step("relaunch");
  startsTheShow();
  check("every chapter to still be open", read("view.mUnlocked") === SONGS.length - 1);
  check("the level to be remembered", raw("view.mHard") === hard);
  step("swipe left; wait 400ms");
  check("the list to go round to the first chapter", read("view.mChapter") === 0);
  shot("list");
  for (const [chapter, best] of bests.entries()) check(`the best of chapter ${chapter + 1} to still be there`, numbers(`storage["${only}${chapter}"]`)[0] === best);
} else {
  startsTheShow();
  step("press down; wait 300ms; swipe left; wait 400ms; press up; wait 300ms");
  check("no other chapter to be open yet", read("view.mChapter") === 0);
  step("press back; wait 300ms");
  expect("BACK to lead to the title", mode() === TITLE);
  step(TAP);
  pick(false);
  expect("the story", mode() === READING);
  readOn();
  expect("loading", mode() === LOADING);
  step("press back; wait 400ms");
  expect("BACK while loading to lead to the title", mode() === TITLE);
  step(TAP);
  pick(false);
  readOn();
  expect("loading", mode() === LOADING);
  step("suspend 3s");

  play(false, { until: 9000 });
  const heard = read("view.mGig.mHits");
  step("press start; wait 300ms");
  expect("START to pause", mode() === PAUSED);
  shot("paused");
  const at = read("view.mGig.mT");
  step("wait 5s");
  check("the song to wait while paused", read("view.mGig.mT") === at && read("view.mGig.mHits") === heard);
  step("press start");
  play(false, { until: 20000 });
  step("press back; wait 300ms");
  expect("BACK to pause", mode() === PAUSED);
  step("tap 233 233");
  play(false, { until: 30000 });
  step("suspend 6s; wait 300ms");
  expect("being covered to pause", mode() === PAUSED);
  step("tap 233 233");
  play(false);
  const good = result(false);
  check("a song with three breaks to go well", good.percent >= 85);
  step("press back; wait 400ms");
  expect("BACK on the result to lead to the title", mode() === TITLE);
  step("relaunch");
  startsTheShow();
  check("the second chapter to be offered", read("view.mChapter") === 1);
  step("press up; wait 300ms");
  expect("the first chapter", read("view.mChapter") === 0);
  shot("list");

  pick(false);
  readOn();
  play(false, { error: 60, hits: (i) => i % 5 !== 4 });
  const worse = result(false);
  check("a worse run to leave the best", worse.score < good.score && worse.best === good.best && worse.percent === good.percent);
  step(`${CARD_REST}; ${TAP}`);
  readOn();

  play(false, { hits: () => false });
  expect("a song that nobody plays to stop", mode() === STOPPED);
  step("wait 200ms");
  shot("stopped");
  step("tap 233 233; wait 100ms");
  check("a tap meant for the song not to answer the card", mode() === STOPPED);
  check("no score for a song that stopped", saved("normal1") === undefined && saved("unlocked") === 1);
  step(`${CARD_REST}; tap 233 233`);
  play(false);
  result(false);
  check("the third chapter to open", saved("unlocked") === 2);
  step(`${CARD_REST}; ${TAP}`);
  readOn();
  play(false, { until: 8000 });
  step("relaunch; wait 500ms");
  check("leaving in the middle of a song to lose nothing", mode() === TITLE && read("view.mChapter") === 2);
}
console.log(`${only}: done, ${spread(frameMs)}`);
warnings();
