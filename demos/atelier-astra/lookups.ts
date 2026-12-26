export interface ViewLookups {
  /** Per walking spot: the visible spans, the mirrored span and the shadow's clip, each packed in one number. */
  track: number[][];
  /** The spot each tapped square leads to, three ten-bit spot numbers in each number. */
  taps: number[];
}

export function branch(key: string, from: number, to: number, leaf: (i: number) => string, indent = "    "): string {
  if (to - from === 1) return indent + "return " + leaf(from) + ";\n";
  const mid = Math.floor((from + to) / 2);
  return (
    indent +
    "if (" +
    key +
    " < " +
    mid +
    ") {\n" +
    branch(key, from, mid, leaf, indent + "    ") +
    indent +
    "}\n" +
    branch(key, mid, to, leaf, indent)
  );
}

// monkeyc's time grows with about the square of the branches in one function.
const ROWS_PER_FUNCTION = 32;

export function tableFunctions(name: string, rows: number[][]): string[] {
  const parts = Array.from({ length: Math.ceil(rows.length / ROWS_PER_FUNCTION) }, (_, i) => i * ROWS_PER_FUNCTION);
  const fn = (id: string, body: string) => `(:extendedCode)\nfunction ${id}(key as Number) as Array<Number> {\n${body}}`;
  return [
    fn(name, parts.slice(0, -1).map((_, i) => `    if (key < ${parts[i + 1]}) {\n        return ${name}${i}(key);\n    }\n`).join("") + `    return ${name}${parts.length - 1}(key);\n`),
    ...parts.map((from, i) => fn(`${name}${i}`, branch("key", from, Math.min(from + ROWS_PER_FUNCTION, rows.length), (row) => JSON.stringify(rows[row])))),
  ];
}

const SPOTS_PER_BLOCK = 24;

// JSON resources rather than (:extendedCode) functions full of numbers, which Garmin's compiler is very
// slow on. A load holds up the frame, so a turn's views share a table instead of loading one each
// (README.md, "Tables as data").
export function viewLookups(views: ViewLookups[], arc: number): { code: string[]; xml: string } {
  const places = views[0]!.track.length, blocks = Math.ceil(places / SPOTS_PER_BLOCK), turns = views.length / arc;
  const xml = ["<resources>"];
  const resource = (name: string, values: number[]) => xml.push(`    <jsonData id="${name}">[${values.join(",")}]</jsonData>`);
  const columns = (rows: number[][]) => [0, 1, 2].flatMap((column) => rows.map((row) => row[column]!));
  const none = [0, 0, 0];
  for (let turn = 0; turn < turns; turn++) {
    const [stop, ...between] = views.slice(turn * arc, (turn + 1) * arc);
    resource(`Stop${turn}`, columns(stop!.track));
    for (let block = 0; block < blocks; block++) {
      resource(`Turn${turn}Block${block}`, columns(between.flatMap(({ track }) =>
        Array.from({ length: SPOTS_PER_BLOCK }, (_, i) => track[block * SPOTS_PER_BLOCK + i] ?? none))));
    }
  }
  views.forEach(({ taps }, i) => resource(`Taps${i}`, taps));
  xml.push("</resources>", "");
  const ids = (name: string, count: number, id: (i: number) => string) =>
    `(:extendedCode)\nfunction ${name}(i as Number) as ResourceId {\n${branch("i", 0, count, (i) => `Rez.JsonData.${id(i)}`)}}`;
  const column = (name: string, n: number) =>
    `function ${name}(key as Number, p as Number) as Number {\n    return track(key, p, ${n});\n}`;
  return {
    code: [
      `const PLACES = ${places};`,
      `const BLOCK = ${SPOTS_PER_BLOCK};`,
      `const BLOCKS = ${blocks};`,
      "var trackId as Number? = null;",
      "var trackTable as Array<Number> = [];",
      `function track(key as Number, p as Number, column as Number) as Number {
    var turn = key / ARC;
    var step = key % ARC;
    var block = turn * BLOCKS + p / BLOCK;
    var id = step == 0 ? -1 - turn : block;
    if (id != trackId) {
        trackTable = [];
        trackTable = WatchUi.loadResource(step == 0 ? stopId(turn) : turnId(block)) as Array<Number>;
        trackId = id;
    }
    return trackTable[step == 0 ? column * PLACES + p : (column * (ARC - 1) + step - 1) * BLOCK + p % BLOCK];
}`,
      column("visibility", 0),
      column("mirror", 1),
      column("shadowClip", 2),
      "function tapCells(key as Number, index as Number) as Number {\n    return (WatchUi.loadResource(tapsId(key)) as Array<Number>)[index];\n}",
      ids("stopId", turns, (i) => `Stop${i}`),
      ids("turnId", turns * blocks, (i) => `Turn${Math.floor(i / blocks)}Block${i % blocks}`),
      ids("tapsId", views.length, (i) => `Taps${i}`),
    ],
    xml: xml.join("\n"),
  };
}
