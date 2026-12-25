// Guitar and other parts are written one bar at a time as "step:pitches:length:flags", in sixteenths.
// Guitar flags: ~ plays by itself as part of the lick before it, S is a strum across all lanes,
// h is held, L C R pin a lane. A bar of drums is one character per sixteenth.
export type Bar = { g?: string; b?: string; o?: string; v?: string; q?: string; d?: Drums; traps?: string };
export type Drums = { k?: string; s?: string; h?: string; o?: string; c?: string; t?: string; w?: string };
export type Section = { bpm: number; bars: Bar[]; caption?: string; leaves?: number };
export type Song = { id: string; title: string; drive: number; level: number; intro: Bar; sections: Section[] };

const TICK: Drums = { w: "x...x...x...x..." };
const COUNT: Drums = { w: "x...x...x...x..." };
const ROCK: Drums = { k: "x.....x.x.......", s: "....x.......x...", h: "x.x.x.x.x.x.x.x." };
const ROCK2: Drums = { k: "x..x..x.x.x.....", s: "....x.......x..x", h: "x.x.x.x.x.x.x.x." };
const FILL: Drums = { k: "x.....x.x.......", s: "....x.....x.xx.x", t: "........x.xx..x.", h: "x.x.x.x........." };
const FUNK: Drums = { k: "x..x......x..x..", s: "....x..o.o..x...", h: "xxxxxxxxxxxxxxxx" };
const HALF: Drums = { k: "x.......x.x.....", s: "........x.......", h: "x...x...x...x..." };
const DRIVE: Drums = { k: "x...x...x...x...", s: "....x.......x...", h: "..x...x...x...x." };
const crash = (d: Drums): Drums => ({ ...d, c: "x..............." });
const eighths = (n: string) => [0, 2, 4, 6, 8, 10, 12, 14].map((s) => `${s}:${n}:2`).join(",");
const with_ = (bars: Bar[], more: (i: number) => Bar) => bars.map((b, i) => ({ ...b, ...more(i) }));

const EM = "E2+B2+E3+G3+B3", C = "C3+G3+C4+E4", G = "G2+D3+G3+B3", D = "D3+A3+D4+F#4", AM = "A2+E3+A3+C4", F = "F2+C3+F3+A3";

// The tune you play alone in the pawn shop, and again when everyone has gone.
const MOTIF: Bar[] = [
  { g: "0:E3:4,4:G3:4,8:B3:4,12:E4:4" },
  { g: "0:D4:4,4:B3:4,8:G3:8:h" },
  { g: "0:E3:4,4:G3:4,8:C4:4,12:E4:4" },
  { g: "0:D4:4,4:A3:4,8:F#3:8:h" },
];
const MOTIF_LICKS: Bar[] = [
  { g: "0:E3:2,2:G3:2:~,4:B3:4,8:E4:2,10:G4:2:~,12:E4:4" },
  { g: "0:D4:2,2:B3:2:~,4:D4:4,8:G3:8:h" },
  { g: "0:C4:2,2:D4:2:~,4:E4:4,8:G4:2,10:E4:2:~,12:C4:4" },
  { g: "0:D4:2,2:E4:2:~,4:D4:4,8:A3:8:h" },
];

const RATTLE: Bar[] = [
  { g: "0:A2+E3:3,3:A2+E3:1:~,4:C3+G3:4,8:D3+A3:4,12:C3+G3:2,14:A2+E3:2:~" },
  { g: "0:A2+E3:3,3:A2+E3:1:~,4:G3:2,6:A3:2:~,8:C4:4,12:A3:4" },
  { g: "0:A2+E3:3,3:A2+E3:1:~,4:C3+G3:4,8:D3+A3:4,12:E3+B3:4" },
  { g: "0:G3:2,2:E3:2:~,4:D3:2,6:C3:2:~,8:A2+E3+A3:8:Sh" },
];
const RATTLE_CHORUS: Bar[] = [
  { g: `0:${F}:4:S,4:A3:2,6:C4:2:~,8:${F}:4:S,12:C4:4` },
  { g: "0:G2+D3+G3+B3:4:S,4:B3:2,6:D4:2:~,8:G2+D3+G3+B3:4:S,12:D4:4" },
  { g: `0:${AM}:4:S,4:C4:2,6:E4:2:~,8:A4:4,12:E4:4` },
  { g: `0:${AM}:4:S,4:G4:1,5:E4:1:~,6:D4:2:~,8:C4:2,10:D4:2,12:A3:4` },
];
const RATTLE_SOLO: Bar[] = [
  { g: "0:A4:2,2:C5:1:~,3:A4:1:~,4:G4:2,6:E4:2,8:A4:2,10:C5:1:~,11:A4:1:~,12:G4:4" },
  { g: "0:E4:1,1:G4:1:~,2:E4:1:~,3:D4:1:~,4:C4:2,6:D4:2,8:E4:8:h" },
  { g: "0:C5:2,2:A4:1:~,3:G4:1:~,4:A4:2,6:G4:2,8:E4:2,10:D4:2,12:C4:2,14:D4:2" },
  { g: "0:E4:2,2:G4:2:~,4:A4:2,6:C5:2:~,8:A4:8:h" },
];

const UNDER: Bar[] = [
  { g: "0:D3+A3+D4:2,4:F4:2,6:D4:2:~,10:C4:2,12:A3:4" },
  { g: "2:G3:2,4:A3:2,6:C4:2:~,8:D4:4,14:C4:2" },
  { g: "0:D3+A3+D4:2,4:F4:2,6:G4:2:~,8:F4:2,10:D4:2,12:C4:4" },
  { g: "0:A3:2,2:C4:2:~,4:D4:2,6:C4:2:~,8:A3:8:h" },
];
const UNDER_BASS = ["0:D2:2,3:D2:1,6:F2:1,7:G2:1,8:D2:2,11:C2:1,12:A1:2,14:C2:2", "0:D2:2,3:D3:1,6:C3:1,7:A2:1,8:G2:2,11:F2:1,12:G2:1,13:A2:1,14:C3:2"];
const UNDER_LIFT: Bar[] = [
  { g: "0:A#2+F3+A#3+D4:4:S,4:D4:2,6:F4:2:~,8:A#4:4,12:F4:4", b: eighths("A#1") },
  { g: `0:${C}:4:S,4:E4:2,6:G4:2:~,8:C5:4,12:G4:4`, b: eighths("C2") },
  { g: "0:D3+A3+D4+F4:4:S,4:A4:2,6:G4:1:~,7:F4:1:~,8:E4:2,10:F4:2,12:D4:4", b: eighths("D2") },
  { g: "0:A2+E3+A3+C#4:4:S,4:C#4:2,6:E4:2:~,8:A4:8:h", b: eighths("A1") },
];

// Mr. Quartz calls on the q part, in straight glassy sixteenths, and the guitar answers.
const DUEL: Bar[] = [
  { q: "0:E5:1,2:G5:1,4:B5:1,6:G5:1,8:E5:1,10:G5:1,12:B5:1,14:E6:1", g: `0:${EM}:4:S` },
  { q: "0:E5:1", g: "0:E4:2,2:G4:2:~,4:B4:2,6:G4:2,8:E4:2,10:G4:2:~,12:B4:4" },
  { q: "0:D5:1,2:F#5:1,4:A5:1,6:F#5:1,8:D5:1,10:F#5:1,12:A5:1,14:D6:1", g: `0:${D}:4:S` },
  { q: "0:D5:1", g: "0:D4:2,2:F#4:2:~,4:A4:2,6:F#4:2,8:D4:2,10:E4:2:~,12:F#4:4" },
];
const DUEL_TRAPS: Bar[] = [
  { q: "0:C5:1,2:E5:1,4:G5:1,6:E5:1,8:C6:1,10:G5:1,12:E5:1,14:G5:1", g: `0:${C}:4:S,8:E4:4,12:G4:4`, traps: "4:0,10:2" },
  { q: "0:B4:1,4:D#5:1", g: "0:B3:2,2:D#4:2:~,4:F#4:2,6:A4:2:~,8:B4:4,12:F#4:4", traps: "6:0,10:0" },
  { q: "0:E5:1,2:G5:1,4:B5:1,6:G5:1,8:E5:1,10:G5:1,12:B5:1,14:E6:1", g: `0:${EM}:4:S,8:B3:4,12:E4:4`, traps: "4:2,6:0" },
  { q: "0:B4:1,4:D#5:1", g: "0:G4:2,2:F#4:2:~,4:E4:2,6:D#4:2:~,8:B3:8:h", traps: "6:2" },
];
const DUEL_END: Bar[] = [
  { g: "0:E4:1,1:G4:1:~,2:E4:2,4:B4:2,6:G4:2:~,8:E5:2,10:D5:2:~,12:B4:2,14:G4:2" },
  { g: "0:C4:1,1:E4:1:~,2:C4:2,4:G4:2,6:E4:2:~,8:C5:2,10:B4:2:~,12:G4:2,14:E4:2" },
  { g: "0:D4:1,1:F#4:1:~,2:D4:2,4:A4:2,6:F#4:2:~,8:D5:2,10:C5:2:~,12:A4:2,14:F#4:2" },
  { g: `0:B2+F#3+B3+D#4:4:S,4:B3:2,6:D#4:2,8:F#4:2,10:A4:2:~,12:B4:4` },
];
const E_ROOTS = ["E2", "E2", "D2", "D2"], TRAP_ROOTS = ["C2", "B1", "E2", "B1"], END_ROOTS = ["E2", "C2", "D2", "B1"];

const LAST: Bar[] = [
  { g: `0:${G}:4:S,4:D4:4,8:B3:2,10:D4:2:~,12:G4:4`, b: eighths("G2"), o: "0:G3+B3+D4:16", v: "0:D4:6,6:B3:2,8:D4:8" },
  { g: `0:${D}:4:S,4:F#4:4,8:E4:2,10:D4:2:~,12:A3:4`, b: eighths("D2"), o: "0:F#3+A3+D4:16", v: "0:A3:6,6:B3:2,8:A3:8" },
  { g: `0:${EM}:4:S,4:G4:4,8:F#4:2,10:E4:2:~,12:B3:4`, b: eighths("E2"), o: "0:G3+B3+E4:16", v: "0:E4:6,6:D4:2,8:B3:8" },
  { g: `0:${C}:4:S,4:E4:4,8:G4:8:h`, b: eighths("C2"), o: "0:G3+C4+E4:16", v: "0:C4:4,4:D4:4,8:E4:8" },
];
const LAST_HIGH: Bar[] = [
  { g: `0:${G}:4:S,4:B4:2,6:D5:2:~,8:B4:2,10:G4:2,12:D4:4` },
  { g: `0:${D}:4:S,4:A4:2,6:D5:2:~,8:A4:2,10:F#4:2,12:D4:4` },
  { g: `0:${EM}:4:S,4:G4:2,6:B4:2:~,8:E5:2,10:D5:2:~,12:B4:4` },
  { g: `0:${C}:4:S,4:G4:2,6:E4:2,8:${D}:8:Sh` },
];
const lastHigh = LAST_HIGH.map((b, i) => ({ ...LAST[i], ...b }));
const only = (bars: Bar[], keep: (keyof Bar)[]) => bars.map((b) => Object.fromEntries(keep.filter((k) => b[k]).map((k) => [k, b[k]])) as Bar);

export const SONGS: Song[] = [
  {
    id: "Shop", title: "Four Dollar Strings", drive: 1.6, level: 1.15, intro: { d: COUNT },
    sections: [
      { bpm: 92, caption: "Tap when notes hit rings", bars: with_(MOTIF.slice(0, 1), () => ({ d: TICK })) },
      { bpm: 92, caption: "Hold notes with tails", bars: with_([...MOTIF.slice(1), ...MOTIF_LICKS], () => ({ d: TICK })) },
      { bpm: 92, caption: "Tap anywhere for gold", bars: with_([
        { g: `0:${EM}:6:S,8:B3:4,12:G3:4` }, { g: `0:${C}:6:S,8:E4:4,12:C4:4` },
        { g: `0:${G}:6:S,8:B3:4,12:D4:4` }, { g: `0:${D}:6:S,8:A3:4,12:F#3:4` },
        MOTIF_LICKS[0]!, MOTIF_LICKS[1]!, { g: "0:C4:2,2:B3:2:~,4:A3:4,8:G3:4,12:F#3:4" }, { g: `0:${EM}:16:Sh` },
      ], (i) => ({ d: i < 7 ? TICK : {} })) },
    ],
  },
  {
    id: "Rattle", title: "Rattlebones", drive: 5, level: 0.5, intro: { d: { ...COUNT, s: "............x.xx" } },
    sections: [
      { bpm: 122, bars: with_([...RATTLE, ...RATTLE], (i) => ({ d: i % 4 === 0 ? crash(ROCK) : i === 7 ? FILL : ROCK })) },
      { bpm: 122, bars: with_([...RATTLE_CHORUS, ...RATTLE_SOLO], (i) => ({ d: i % 4 === 0 ? crash(ROCK2) : i === 7 ? FILL : ROCK2 })) },
      { bpm: 122, bars: with_([...RATTLE_CHORUS, ...RATTLE.slice(0, 3), { g: "0:G3:2,2:E3:2:~,4:D3:2,6:C3:2:~,8:A2+E3+A3:8:Sh" }],
        (i) => ({ d: i % 4 === 0 ? crash(ROCK2) : i === 7 ? { ...FILL, c: "........x......." } : ROCK2 })) },
    ],
  },
  {
    id: "Under", title: "Undertow", drive: 3, level: 0.55, intro: { d: { ...COUNT, k: "............x.x." }, b: "8:A1:2,10:C2:2,12:D2:2,14:C2:2" },
    sections: [
      { bpm: 104, bars: with_([...UNDER, ...UNDER], (i) => ({ b: UNDER_BASS[i % 2], d: i % 4 === 0 ? crash(FUNK) : FUNK })) },
      { bpm: 104, bars: with_(UNDER_LIFT, (i) => ({ d: i === 0 ? crash(ROCK) : ROCK })) },
      { bpm: 104, bars: with_(UNDER, (i) => ({ b: UNDER_BASS[i % 2], d: i === 0 ? crash(FUNK) : FUNK })) },
      { bpm: 104, bars: with_([...UNDER_LIFT.slice(0, 3), { g: "0:D3+A3+D4+F4:16:Sh", b: "0:D2:16" }], (i) => ({ d: i === 0 ? crash(ROCK2) : i === 3 ? { c: "x...............", k: "x..............." } : ROCK2 })) },
    ],
  },
  {
    id: "Quartz", title: "Sixty Beats a Minute", drive: 6, level: 0.5, intro: { d: { w: "x.......x......." }, q: "0:E5:1,4:E5:1,8:E5:1,12:E5:1" },
    sections: [
      { bpm: 120, bars: with_(DUEL, (i) => ({ b: `0:${E_ROOTS[i]}:16`, o: i < 2 ? "0:E3+G3+B3:16" : "0:D3+F#3+A3:16", d: { ...HALF, w: "x.......x......." } })) },
      { bpm: 126, caption: "Avoid the crystals", bars: with_(DUEL_TRAPS, (i) => ({ b: eighths(TRAP_ROOTS[i]!), o: ["0:C4+E4+G4:16", "0:B3+D#4+F#4:16", "0:B3+E4+G4:16", "0:B3+D#4+F#4:16"][i], d: i === 0 ? crash(DRIVE) : DRIVE })) },
      { bpm: 132, caption: "Pick up the pace!", bars: with_(DUEL, (i) => ({ b: eighths(E_ROOTS[i]!), o: i < 2 ? "0:E3+G3+B3:16" : "0:D3+F#3+A3:16", d: i === 0 ? crash(DRIVE) : DRIVE })) },
      { bpm: 138, bars: with_(DUEL_TRAPS, (i) => ({ b: eighths(TRAP_ROOTS[i]!), o: ["0:C4+E4+G4:16", "0:B3+D#4+F#4:16", "0:B3+E4+G4:16", "0:B3+D#4+F#4:16"][i], d: i === 0 ? crash(ROCK2) : ROCK2 })) },
      { bpm: 144, caption: "He can't keep up!", bars: with_([...DUEL_END, ...DUEL_END.slice(0, 3), { g: `0:${EM}:16:Sh` }],
        (i) => ({ b: i === 7 ? "0:E2:16" : eighths(END_ROOTS[i % 4]!), o: ["0:E4+G4+B4:16", "0:E4+G4+C5:16", "0:D4+F#4+A4:16", i === 7 ? "0:E4+G4+B4:16" : "0:D#4+F#4+B4:16"][i % 4], d: i % 4 === 0 ? crash(DRIVE) : i === 7 ? { c: "x...............", k: "x..............." } : DRIVE })) },
    ],
  },
  {
    id: "Last", title: "Last Second", drive: 4, level: 0.5, intro: { d: COUNT, o: "0:G3+B3+D4:8,8:A3+C4+D4:8" },
    sections: [
      { bpm: 108, bars: with_(LAST, (i) => ({ d: i === 0 ? crash(ROCK) : ROCK })) },
      { bpm: 108, bars: with_(lastHigh, (i) => ({ d: i === 0 ? crash(ROCK2) : i === 3 ? FILL : ROCK2 })) },
      { bpm: 108, caption: "Reverend: Bless you!", leaves: 2, bars: with_(only(LAST, ["g", "b", "v"]), (i) => ({ d: i === 0 ? crash(ROCK) : ROCK })) },
      { bpm: 108, caption: "Marla: I'd hire you.", leaves: 1, bars: with_(only(lastHigh, ["g", "v"]), (i) => ({ d: i === 0 ? crash(ROCK2) : ROCK2 })) },
      { bpm: 108, caption: "Knuckles: I love ya!", leaves: 0, bars: only(LAST, ["g", "v"]) },
      { bpm: 100, caption: "Dot: Let's hear it.", leaves: 3, bars: with_(MOTIF, () => ({ d: TICK })) },
      { bpm: 92, bars: [{ g: "0:C4:2,2:B3:2:~,4:A3:4,8:G3:4,12:F#3:4", d: TICK }, { g: "0:G2+D3+G3+B3+D4+G4:16:Sh" }] },
    ],
  },
];
