import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const COMMANDS = ["chromium", "google-chrome", "chrome"];
const MAC_APPS = ["Google Chrome", "Chromium"];
const PLAYWRIGHT_SHELLS = "chromium_headless_shell-*/chrome-headless-shell-mac-*/chrome-headless-shell";

export const WHERE_BROWSERS_ARE = `${COMMANDS.join(", ")}, and on a Mac Playwright's Chromium and ${MAC_APPS.join(" or ")} in Applications`;

export function macBrowser(home: string, applications: string): string | undefined {
  const cache = join(home, "Library/Caches/ms-playwright");
  const shells = existsSync(cache) ? [...new Bun.Glob(PLAYWRIGHT_SHELLS).scanSync({ cwd: cache, absolute: true })] : [];
  const newest = shells.sort((a, b) => a.localeCompare(b, "en", { numeric: true })).at(-1);
  return newest ?? MAC_APPS.map((name) => join(applications, `${name}.app/Contents/MacOS/${name}`)).find(existsSync);
}

export function findBrowser(): string | undefined {
  const command = COMMANDS.map((name) => Bun.which(name)).find((path) => path !== null);
  return process.env.CHROME ?? command ?? (process.platform === "darwin" ? macBrowser(homedir(), "/Applications") : undefined);
}
