// The PRG's watch face config section, from resources/<…>/<watchface-config>,
// is protobuf (decoded from builds of the SDK's ConfigurableWatchFace sample
// with and without the config):
//   1 styles { 1 repeated style { 1 id, 2 label }, 2 default index }
//   2 repeated complication { 1 id, 2 repeated type, 3 default index }
//   3 accent colors, 4 complication colors { 1 repeated { 1 rgb, 2 label }, 2 default index }
// An empty colour list is allowAny; a complication with no types allows any.
export interface WatchFaceConfigTable {
  styles: number[];
  defaultStyle: number | null;
  complications: { id: number; types: number[]; defaultType: number | null }[];
  accentColors: number[];
  defaultAccent: number | null;
  complicationColors: number[];
  defaultComplicationColor: number | null;
}

type Field = { n: number; v: number } | { n: number; bytes: Uint8Array };

function fields(b: Uint8Array): Field[] {
  const out: Field[] = [];
  let p = 0;
  const varint = () => {
    let v = 0, mul = 1;
    for (;;) {
      if (p >= b.length) throw new Error("watch face config: the section ends in the middle of a number");
      const byte = b[p++]!;
      v += (byte & 0x7f) * mul;
      if (byte < 0x80) return v;
      mul *= 128;
    }
  };
  while (p < b.length) {
    const key = varint(), n = Math.floor(key / 8), wire = key & 7;
    if (wire === 0) out.push({ n, v: varint() });
    else if (wire === 2) {
      const len = varint();
      out.push({ n, bytes: b.subarray(p, p + len) });
      p += len;
    } else throw new Error(`watch face config: unexpected protobuf wire type ${wire}`);
  }
  return out;
}

const num = (fs: Field[], n: number): number | null => {
  const f = fs.find((x) => x.n === n && "v" in x);
  return f && "v" in f ? f.v : null;
};
const subs = (fs: Field[], n: number) => fs.filter((x): x is { n: number; bytes: Uint8Array } => x.n === n && "bytes" in x).map((x) => fields(x.bytes));

export function readWatchFaceConfig(body: Uint8Array): WatchFaceConfigTable {
  const top = fields(body);
  const list = (n: number) => {
    const m = subs(top, n)[0] ?? [];
    const values = subs(m, 1).map((c) => num(c, 1) ?? 0);
    const d = num(m, 2);
    return { values, def: d === null ? null : (values[d] ?? null) };
  };
  const styleMsg = subs(top, 1)[0] ?? [];
  const styles = subs(styleMsg, 1).map((s) => num(s, 1) ?? 0);
  const ds = num(styleMsg, 2);
  const accent = list(3), cx = list(4);
  return {
    styles,
    defaultStyle: ds === null ? null : (styles[ds] ?? null),
    complications: subs(top, 2).map((c) => {
      const types = c.filter((f) => f.n === 2 && "v" in f).map((f) => ("v" in f ? f.v : 0));
      const d = num(c, 3);
      return { id: num(c, 1) ?? 0, types, defaultType: d === null ? null : (types[d] ?? null) };
    }),
    accentColors: accent.values,
    defaultAccent: accent.def,
    complicationColors: cx.values,
    defaultComplicationColor: cx.def,
  };
}
