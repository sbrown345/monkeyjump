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

// JSON resources rather than (:extendedCode) functions full of numbers: those keep the tables off the
// heap too, but Garmin's compiler took many times longer over them (README.md, "Tables as data").
export function viewLookups(views: ViewLookups[]): { code: string[]; xml: string } {
  const places = views[0]!.track.length;
  const resource = (name: string, i: number, values: number[]) => `    <jsonData id="${name}${i}">[${values.join(",")}]</jsonData>`;
  const byView = (name: string) =>
    `(:extendedCode)\nfunction ${name.toLowerCase()}Id(key as Number) as ResourceId {\n${branch("key", 0, views.length, (i) => `Rez.JsonData.${name}${i}`)}}`;
  const column = (name: string, offset: string) =>
    `function ${name}(key as Number, p as Number) as Number {\n    return track(key)[${offset}p];\n}`;
  return {
    code: [
      `const PLACES = ${places};`,
      "var trackKey as Number = -1;",
      "var trackTable as Array<Number> = [];",
      "function track(key as Number) as Array<Number> {\n    if (key != trackKey) {\n        trackTable = [];\n        trackTable = WatchUi.loadResource(trackId(key)) as Array<Number>;\n        trackKey = key;\n    }\n    return trackTable;\n}",
      column("visibility", ""),
      column("mirror", "PLACES + "),
      column("shadowClip", "PLACES * 2 + "),
      "function tapCells(key as Number, index as Number) as Number {\n    return (WatchUi.loadResource(tapsId(key)) as Array<Number>)[index];\n}",
      byView("Track"),
      byView("Taps"),
    ],
    xml: [
      "<resources>",
      ...views.flatMap(({ track, taps }, i) => [
        resource("Track", i, [0, 1, 2].flatMap((k) => track.map((v) => v[k]!))),
        resource("Taps", i, taps),
      ]),
      "</resources>",
      "",
    ].join("\n"),
  };
}
