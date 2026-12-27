import { expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { buildCold, findJungle } from "../src/build/build.ts";
import { ensureDevKey, keySigner } from "../src/build/keys.ts";
import { lint } from "../src/lint/lint.ts";
import { parsePrg, signerOf } from "../src/prg/reader.ts";
import { DEFAULT_DEVICE, installedDevices, loadProfile } from "../src/sim/profile.ts";

test("when monkeyc crashes on `new X({ :k => v }) has :m`, the build names the line", () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-newhas-"));
  try {
    cpSync(join(import.meta.dir, "..", "fixtures", "arity"), dir, { recursive: true, filter: (p) => !p.includes("/bin") });
    const app = join(dir, "source", "ArityApp.mc");
    const lines = readFileSync(app, "utf8").split("\n");
    const at = lines.findIndex((l) => l.includes("System.println(Math.sqrt(4.0));"));
    lines.splice(at + 1, 0, '        System.println(new WatchUi.Menu2({ :title => "t" }) has :noSuchMember);');
    writeFileSync(app, lines.join("\n"));
    const r = buildCold(dir, { out: join(dir, "bin", "A.prg") });
    expect(r.ok).toBe(false);
    expect(r.errors).toContainEqual(expect.objectContaining({ file: join("source", "ArityApp.mc"), line: at + 2 }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 120_000);

test("a built PRG names the key that signed it, so a push can tell a different signer", () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-signer-"));
  const saved = process.env.CIQ_KEY;
  try {
    const pem = join(dir, "key.pem"), der = join(dir, "key.der");
    execFileSync("openssl", ["genrsa", "-out", pem, "4096"], { stdio: "pipe" });
    execFileSync("openssl", ["pkcs8", "-topk8", "-inform", "PEM", "-outform", "DER", "-in", pem, "-out", der, "-nocrypt"], { stdio: "pipe" });
    process.env.CIQ_KEY = der;
    cpSync(join(import.meta.dir, "..", "fixtures", "arity"), join(dir, "app"), { recursive: true, filter: (p) => !p.includes("/bin") });
    const r = buildCold(join(dir, "app"), { out: join(dir, "A.prg") });
    expect(r.ok).toBe(true);
    expect(signerOf(parsePrg(readFileSync(join(dir, "A.prg"))))).toBe(keySigner(der));
  } finally {
    if (saved === undefined) delete process.env.CIQ_KEY;
    else process.env.CIQ_KEY = saved;
    rmSync(dir, { recursive: true, force: true });
  }
}, 120_000);

test("CIQ_KEY naming a missing file stops the build instead of signing with another key", () => {
  const saved = process.env.CIQ_KEY;
  process.env.CIQ_KEY = join(tmpdir(), "mj-no-such-key.der");
  try {
    expect(() => ensureDevKey()).toThrow(/doesn't exist/);
  } finally {
    if (saved === undefined) delete process.env.CIQ_KEY;
    else process.env.CIQ_KEY = saved;
  }
});

test("first builds that start together all sign with the key that is kept", async () => {
  const home = mkdtempSync(join(tmpdir(), "mj-first-key-"));
  try {
    const code = `import { ensureDevKey, keySigner } from ${JSON.stringify(join(import.meta.dir, "..", "src", "build", "keys.ts"))}; console.log(keySigner(ensureDevKey()));`;
    const signer = () => new Response(Bun.spawn([process.execPath, "-e", code], { env: { ...process.env, HOME: home, CIQ_KEY: undefined }, stderr: "ignore" }).stdout).text();
    const used = await Promise.all([signer(), signer(), signer(), signer()]);
    expect(new Set(used)).toEqual(new Set([await signer()]));
    expect(readdirSync(join(home, ".monkeyjump"))).toEqual(["developer_key.der"]);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}, 60_000);

test("lint lets an app build Position.Location values without Positioning, and wants it to read the position", () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-position-"));
  try {
    const lintWith = (line: string, addPosPerm = false) => {
      cpSync(join(import.meta.dir, "..", "fixtures", "arity"), join(dir, "app"), { recursive: true, filter: (p) => !p.includes("/bin") });
      if (addPosPerm) {
        const mf = join(dir, "app", "manifest.xml");
        writeFileSync(mf, readFileSync(mf, "utf8").replace("</iq:permissions>", '<iq:uses-permission id="Positioning"/></iq:permissions>'));
      }
      const app = join(dir, "app", "source", "ArityApp.mc");
      const lines = readFileSync(app, "utf8").split("\n");
      lines.splice(lines.findIndex((l) => l.includes("System.println(Math.sqrt(4.0));")) + 1, 0, line);
      writeFileSync(app, lines.join("\n"));
      const r = buildCold(join(dir, "app"), { out: join(dir, "A.prg") });
      expect(r.ok).toBe(true);
      const prg = parsePrg(readFileSync(join(dir, "A.prg")));
      return lint(prg, { ciq: "6.0.3" }).filter((f) => f.rule === "permission").map((f) => f.message);
    };
    expect(lintWith('        System.println(new Toybox.Position.Location({ :latitude => 51.5, :longitude => -0.1, :format => :degrees }).toDegrees());')).toEqual([]);
    expect(lintWith("        System.println(Toybox.Position.getInfo());").join()).toContain("Positioning");
    expect(lintWith("        System.println(Toybox.Position.getInfo());", true)).toEqual([]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 120_000);

test("an expression three thousand terms long compiles", () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-long-"));
  try {
    cpSync(join(import.meta.dir, "..", "fixtures", "arity"), dir, { recursive: true, filter: (p) => !p.includes("/bin") });
    writeFileSync(join(dir, "source", "Long.mc"), `function long(n as Toybox.Lang.Number) as Toybox.Lang.Number { return ${Array(3000).fill("n").join(" + ")}; }\n`);
    const built = buildCold(dir, { out: join(dir, "bin", "A.prg") });
    expect(built.raw).not.toContain("StackOverflowError");
    expect(built.ok).toBe(true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 120_000);

test("a build for a watch the manifest lacks takes that watch's own resources, from a folder with a space in its name", () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-try-")), app = join(dir, "my app");
  const device = installedDevices().find((id) => id !== DEFAULT_DEVICE && Number.parseInt(loadProfile(id).ciqVersion) >= 5)!, strings = join(app, `resources-${device}`, "strings");
  try {
    cpSync(join(import.meta.dir, "..", "fixtures", "arity"), app, { recursive: true, filter: (p) => !p.includes("/bin") });
    mkdirSync(strings, { recursive: true });
    writeFileSync(join(strings, "strings.xml"), '<strings><string id="AppName">OnlyThisWatch</string></strings>\n');
    const files = readdirSync(app).sort(), out = join(dir, "A.prg");
    const r = buildCold(app, { out, device, tryDevice: true });
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
    expect(readFileSync(out).includes("OnlyThisWatch")).toBe(true);
    expect(readdirSync(app).sort()).toEqual(files);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 120_000);

test("a build doesn't take the jungle of a --try build that is running in the same folder", () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-jungle-"));
  try {
    for (const name of [".mj-try-a1d5f58b.jungle", "custom.jungle"]) writeFileSync(join(dir, name), "");
    expect(findJungle(dir)).toBe(join(dir, "custom.jungle"));
    rmSync(join(dir, "custom.jungle"));
    expect(() => findJungle(dir)).toThrow("no .jungle file");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
