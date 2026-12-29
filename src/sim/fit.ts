// Writes a FIT file, from Garmin's public FIT protocol and its FIT SDK's profile (developer.garmin.com/fit).

const BASE = {
  enum: { id: 0x00, bytes: 1, invalid: 0xff },
  sint8: { id: 0x01, bytes: 1, invalid: 0x7f },
  uint8: { id: 0x02, bytes: 1, invalid: 0xff },
  sint16: { id: 0x83, bytes: 2, invalid: 0x7fff },
  uint16: { id: 0x84, bytes: 2, invalid: 0xffff },
  sint32: { id: 0x85, bytes: 4, invalid: 0x7fffffff },
  uint32: { id: 0x86, bytes: 4, invalid: 0xffffffff },
  string: { id: 0x07, bytes: 1, invalid: 0 },
  float32: { id: 0x88, bytes: 4, invalid: 0xffffffff },
  float64: { id: 0x89, bytes: 8, invalid: 0xffffffff },
  byte: { id: 0x0d, bytes: 1, invalid: 0xff },
} as const;
export type FitType = keyof typeof BASE;

const NUMBERS = { sint8: "setInt8", uint8: "setUint8", sint16: "setInt16", uint16: "setUint16", sint32: "setInt32", uint32: "setUint32", float32: "setFloat32", float64: "setFloat64" } as const;

export const baseTypeId = (type: FitType): number => BASE[type].id;

// Fills `count` elements: what isn't given stays FIT's "no value", and a number that is too big wraps.
export function fitNumbers(type: keyof typeof NUMBERS, values: (number | bigint)[], count = values.length): Uint8Array {
  const { bytes, invalid } = BASE[type], out = new Uint8Array(bytes * count), view = new DataView(out.buffer);
  if (type === "float32" || type === "float64") out.fill(0xff);
  else for (let i = 0; i < count; i++) view[NUMBERS[type]](i * bytes, invalid, true);
  values.forEach((v, i) => view[NUMBERS[type]](i * bytes, typeof v === "bigint" ? Number(type.startsWith("float") ? v : BigInt.asIntN(32, v)) : v, true));
  return out;
}

export function fitText(text: string, count?: number): Uint8Array {
  const bytes = new TextEncoder().encode(text), out = new Uint8Array(count ?? bytes.length + 1);
  out.set(bytes.subarray(0, out.length - 1));
  return out;
}

export interface FitField { num: number; type: FitType; data: Uint8Array }
export interface DeveloperField { id: number; data: Uint8Array }

const PROTOCOL_2_0 = 0x20, PROFILE_VERSION = 2100, HEADER_BYTES = 14, MOST_LOCAL_TYPES = 16;
const DEFINITION = 0x40, HAS_DEVELOPER_FIELDS = 0x20, LITTLE_ENDIAN = 0;
export const DEVELOPER_DATA_INDEX = 0;

const CRC_TABLE = [0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400];
function crcOf(bytes: Uint8Array): number {
  let crc = 0;
  for (const byte of bytes) for (const nibble of [byte & 0xf, byte >> 4]) crc = (crc >> 4) ^ CRC_TABLE[crc & 0xf]! ^ CRC_TABLE[nibble]!;
  return crc;
}
const uint16 = (n: number) => [n & 0xff, n >> 8];

export class FitWriter {
  private out: number[] = [];
  private localTypes = new Map<number, { local: number; definition: string }>();

  message(number: number, fields: FitField[], developer: DeveloperField[] = []) {
    const definition = [
      0, LITTLE_ENDIAN, ...uint16(number), fields.length, ...fields.flatMap(({ num, type, data }) => [num, data.length, BASE[type].id]),
      ...(developer.length ? [developer.length, ...developer.flatMap(({ id, data }) => [id, data.length, DEVELOPER_DATA_INDEX])] : []),
    ];
    const known = this.localTypes.get(number), local = known?.local ?? this.localTypes.size, text = definition.join();
    if (local >= MOST_LOCAL_TYPES) throw new Error("a FIT file has 16 kinds of message at most");
    if (known?.definition !== text) {
      this.out.push(DEFINITION | (developer.length ? HAS_DEVELOPER_FIELDS : 0) | local, ...definition);
      this.localTypes.set(number, { local, definition: text });
    }
    this.out.push(local);
    for (const { data } of [...fields, ...developer]) for (const byte of data) this.out.push(byte);
  }

  finish(): Uint8Array {
    const size = this.out.length, header = [HEADER_BYTES, PROTOCOL_2_0, ...uint16(PROFILE_VERSION), ...uint16(size & 0xffff), ...uint16(size >>> 16), ...new TextEncoder().encode(".FIT")];
    const body = Uint8Array.from([...header, ...uint16(crcOf(Uint8Array.from(header)))]), file = new Uint8Array(HEADER_BYTES + size + 2);
    file.set(body);
    file.set(this.out, HEADER_BYTES);
    file.set(uint16(crcOf(file.subarray(0, HEADER_BYTES + size))), HEADER_BYTES + size);
    return file;
  }
}
