import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { macBrowser } from "../tools/find-browser.ts";

const home = mkdtempSync(join(tmpdir(), "mj-find-browser-")), applications = join(home, "Applications");
afterAll(() => rmSync(home, { recursive: true, force: true }));

test("a Mac's browser is found though it isn't a command, and Playwright's newest one comes first", async () => {
  expect(macBrowser(home, applications)).toBeUndefined();
  const chrome = join(applications, "Google Chrome.app/Contents/MacOS/Google Chrome");
  await Bun.write(chrome, "");
  expect(macBrowser(home, applications)).toBe(chrome);
  const shell = (revision: number) => join(home, `Library/Caches/ms-playwright/chromium_headless_shell-${revision}/chrome-headless-shell-mac-arm64/chrome-headless-shell`);
  for (const revision of [999, 1260]) await Bun.write(shell(revision), "");
  expect(macBrowser(home, applications)).toBe(shell(1260));
});
