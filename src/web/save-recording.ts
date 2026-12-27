import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { RECORDING_FILE, REPORT_NAME, VOICE_FILE } from "./recording.ts";

export const RECORDINGS = join(homedir(), ".monkeyjump", "recordings");

const allowed = (name: string) => name === VOICE_FILE || name === RECORDING_FILE || name === "RECORDING.md" || REPORT_NAME.test(name);

export async function saveRecording(form: FormData, root: string): Promise<string> {
  const files = [...form].map(([name, file]) => {
    if (!allowed(name) || typeof file === "string") throw new Error(`Unexpected file ${JSON.stringify(name)}`);
    return { name, file };
  });
  for (const name of [VOICE_FILE, RECORDING_FILE]) if (!files.some((f) => f.name === name)) throw new Error(`Missing ${name}`);
  const { app } = JSON.parse(await files.find((f) => f.name === RECORDING_FILE)!.file.text()) as { app?: unknown };
  const slug = String(app).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "app";
  const folder = join(root, `${new Date().toISOString().replace(/\.\d+Z$/, "").replace(/[T:]/g, "-")}-${slug}`);
  mkdirSync(root, { recursive: true, mode: 0o700 });
  mkdirSync(folder, { mode: 0o700 });
  for (const { name, file } of files) writeFileSync(join(folder, name), new Uint8Array(await file.arrayBuffer()), { mode: 0o600, flag: "wx" });
  return folder;
}
