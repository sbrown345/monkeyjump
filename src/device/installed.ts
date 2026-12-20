export interface WatchApp { label: string; prg: string; bytes: number; appId: string }

type Field = { id: number; value: number | Uint8Array };

// The watch writes GARMIN/Apps/OUT.BIN, its list of installed apps, when USB
// connects. It is a protobuf without a published schema, read off firmware
// 7.22, where the sizes matched the PRGs pushed. Garmin's own apps have no PRG.
const REPLY = 3, LIST = 2, APP = 3;
const APP_ID = 1, LABEL = 3, PRG = 6, BYTES = 7;

function fieldsOf(bytes: Uint8Array): Field[] {
  const out: Field[] = [];
  let at = 0;
  const varint = () => {
    let value = 0, scale = 1;
    for (;;) {
      const byte = bytes[at++];
      if (byte === undefined) throw new Error("OUT.BIN ends inside a number");
      value += (byte & 127) * scale;
      if (byte < 128) return value;
      scale *= 128;
    }
  };
  while (at < bytes.length) {
    const tag = varint(), id = Math.floor(tag / 8), kind = tag % 8;
    if (kind === 0) out.push({ id, value: varint() });
    else {
      const size = kind === 2 ? varint() : kind === 1 ? 8 : kind === 5 ? 4 : NaN;
      if (!(at + size <= bytes.length)) throw new Error(`OUT.BIN has a field mj can't read at byte ${at}`);
      out.push({ id, value: bytes.subarray(at, at + size) });
      at += size;
    }
  }
  return out;
}

export function readInstalledApps(file: Uint8Array): WatchApp[] {
  const apps = new Map<string, WatchApp>();
  const inside = (parent: Uint8Array, id: number) => fieldsOf(parent).flatMap((f) => f.id === id && f.value instanceof Uint8Array ? [f.value] : []);
  for (const entry of inside(file, REPLY).flatMap((r) => inside(r, LIST)).flatMap((l) => inside(l, APP))) {
    const fields = fieldsOf(entry);
    const raw = (id: number) => fields.find((f) => f.id === id)?.value;
    const text = (id: number) => {
      const v = raw(id);
      return v instanceof Uint8Array ? new TextDecoder().decode(v) : "";
    };
    const bytes = raw(BYTES), appId = raw(APP_ID), prg = text(PRG);
    if (!prg || typeof bytes !== "number" || !(appId instanceof Uint8Array)) continue;
    const id = Buffer.from(appId).toString("hex");
    apps.set(id, { label: text(LABEL), prg: `${prg.toUpperCase()}.PRG`, bytes, appId: id });
  }
  return [...apps.values()];
}
