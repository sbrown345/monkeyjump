import { readdirSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_DEVICE, deviceInstalled } from "../src/sim/profile.ts";

export const otherMeasuredWatches = () => readdirSync(join(import.meta.dir, "..", "profiles")).flatMap((file) => {
  const id = /^([a-z0-9]+)\.json$/.exec(file)?.[1];
  return id && id !== DEFAULT_DEVICE && deviceInstalled(id) ? [id] : [];
});
