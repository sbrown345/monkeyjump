import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { z } from "zod";
import { ciqHome, DEFAULT_DEVICE, type MeasuredOn } from "../sim/profile.ts";

const SEEN = join(homedir(), ".monkeyjump", "watch-firmware.json");

const seenWatches = z.record(z.string(), z.object({ firmware: z.string(), seen: z.string() }));
export type SeenWatches = z.infer<typeof seenWatches>;

export function readGarminDevice(xml: string): { partNumber: string; firmware: string } | null {
  const model = /<Model>([\s\S]*?)<\/Model>/.exec(xml)?.[1] ?? "";
  const part = /<PartNumber>\s*([\w-]+)\s*</.exec(model)?.[1];
  const version = /<SoftwareVersion>\s*(\d+)\s*</.exec(model)?.[1];
  return part && version ? { partNumber: part, firmware: (Number(version) / 100).toFixed(2) } : null;
}

const compilerParts = z.object({ partNumbers: z.array(z.object({ number: z.string().optional() })).optional() });

export function partNumbersOf(device: string): string[] {
  const parsed = compilerParts.parse(JSON.parse(readFileSync(join(ciqHome(), "Devices", device, "compiler.json"), "utf8")));
  return (parsed.partNumbers ?? []).flatMap((p) => p.number ?? []);
}

export function deviceOfPart(partNumber: string): string | null {
  const dir = join(ciqHome(), "Devices");
  if (!existsSync(dir)) return null;
  for (const id of readdirSync(dir)) {
    const file = join(dir, id, "compiler.json");
    if (!existsSync(file)) continue;
    const parsed = compilerParts.safeParse(JSON.parse(readFileSync(file, "utf8")));
    if (parsed.success && parsed.data.partNumbers?.some((p) => p.number === partNumber)) return id;
  }
  return null;
}

export function seenFirmware(file = SEEN): SeenWatches {
  if (!existsSync(file)) return {};
  const parsed = seenWatches.safeParse(JSON.parse(readFileSync(file, "utf8")));
  return parsed.success ? parsed.data : {};
}

export function recordFirmware(device: string, firmware: string, file = SEEN): void {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, JSON.stringify({ ...seenFirmware(file), [device]: { firmware, seen: new Date().toISOString().slice(0, 10) } }, null, 2) + "\n");
  renameSync(temporary, file);
}

export interface Timings { id: string; costsFrom: string; measuredOn?: MeasuredOn }

export function firmwareNotice(timings: Timings, seen: SeenWatches = seenFirmware()): string | null {
  const watch = seen[timings.costsFrom];
  if (!watch || !timings.measuredOn || watch.firmware === timings.measuredOn.firmware) return null;
  const flag = timings.costsFrom === DEFAULT_DEVICE ? "" : ` --device ${timings.costsFrom}`;
  return `OLD TIMINGS: the ${timings.costsFrom} runs firmware ${watch.firmware} (seen ${watch.seen}), but mj's timings were measured on ${timings.measuredOn.firmware}. Measure again: \`mj lab push probe film speed calls${flag}\`, run those apps on the watch in that order, then \`mj lab read probe film speed${flag}\``;
}

export interface ConnectedWatch { device: string; partNumber: string; firmware: string }

export function connectedWatch(get: (path: string, local: string) => { ok: boolean }): ConnectedWatch | null {
  const dir = mkdtempSync(join(tmpdir(), "mj-watch-"));
  try {
    const local = join(dir, "GarminDevice.xml");
    const info = get("GARMIN/GarminDevice.xml", local).ok ? readGarminDevice(readFileSync(local, "utf8")) : null;
    return info && { device: deviceOfPart(info.partNumber) ?? info.partNumber, ...info };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
