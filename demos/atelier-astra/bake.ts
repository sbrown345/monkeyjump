import { mkdirSync, writeFileSync } from "node:fs";
import { world } from "./worlds";
import { point, tau } from "./model";

const cache = "out/astra";
mkdirSync(cache, { recursive: true });
const arc = 16;
const stops = [
  [0, 11.5, 3.8, 2.4, 410],
  [66, 9.6, 6.6, 1.85, 388],
  [153, 0.45, 13.4, 1, 483],
  [231, 9.3, 1.2, 2.32, 360],
  [360, 11.5, 3.8, 2.4, 410],
];
const cameras = Array.from({ length: arc * 4 }, (_, i) => {
  const j = Math.floor(i / arc);
  const t = (i % arc) / arc;
  const [degrees, r, z, aim, f] = stops[j]!.map((v, n) => v + (stops[j + 1]![n]! - v) * t * t * (3 - 2 * t));
  const yaw = (degrees! * tau) / 360;
  return { eye: point(yaw, r!, z!), aim, f, yaw };
});
const path = Array.from({ length: 320 }, (_, i) => {
  const detour = Math.max(0, 1 - Math.abs((i % 160) - 80) / 10);
  return point((i * tau) / 320, 3.72 + 1.55 * detour, 0);
});
const lights = Array.from({ length: 16 }, (_, i) => point(((116 + i * 8.5) * tau) / 360, 0.8, 0.6));
writeFileSync(cache + "/route.json", JSON.stringify({ arc, cameras, path, lights }));
for (let i = 0; i < 3; i++) writeFileSync(cache + "/world" + i + ".json", JSON.stringify(world(i)));
