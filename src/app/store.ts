import { spawnSync } from "node:child_process";
import { createHash, createPrivateKey, createPublicKey, randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { constants, homedir, tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { z } from "zod";
import { diagnostics, findJungle, isTemporaryCopy, runMonkeyc, type Diag } from "../build/build.ts";
import { existingDevKey, keySigner } from "../build/keys.ts";
import { partNumbersOf } from "../device/firmware.ts";
import { lintRelease } from "../lint/lint.ts";
import { lintStoreSize } from "../lint/store-size.ts";
import { enrichPrg } from "../prg/debugxml.ts";
import { isReleaseBuild, parsePrg, signerOf } from "../prg/reader.ts";
import { loadProfile, requireDevice } from "../sim/profile.ts";
import { stringResource } from "../sim/resources.ts";
import { attrIn, manifestPath, readManifest, type AppManifest } from "./project.ts";

export const STORE_FILE = "store.json";
export const STORE_ENVS = ["beta", "prod"] as const;
export type StoreEnv = (typeof STORE_ENVS)[number];

const appId = z.string().regex(/^[0-9a-f]{32}$/, "an app ID is 32 lowercase hex digits");
const storeSchema = z.strictObject({
  prod: z.strictObject({ id: appId }),
  beta: z.strictObject({ id: appId, name: z.string().regex(/^(?=.*\S)[^<>&"'\p{Cc}]+$/u, "an app's name can't be blank or hold < > & quotes or line breaks") }),
  publicKeySha256: z.string().regex(/^[0-9a-f]{64}$/, "publicKeySha256 is 64 lowercase hex digits"),
}).refine((s) => s.prod.id !== s.beta.id, "the beta and prod app IDs must differ");
export type StoreConfig = z.infer<typeof storeSchema>;

export interface StoreSetup { file: string; manifest: string; config: StoreConfig; key: string; created: boolean }

export interface StoreExport {
  env: StoreEnv; iq: string; bytes: number; ms: number;
  id: string; name: string | null; version: string | null;
  watches: { device: string; parts: number }[];
  warnings: string[];
}

export class ExportBuildError extends Error {
  constructor(readonly errors: Diag[], raw: string) {
    super(errors.map((e) => `${e.file ? `${e.file}:${e.line}: ` : ""}${e.message}`).join("\n") || raw);
  }
}

const publicKeyHashOf = (spkiDer: Uint8Array) => createHash("sha256").update(spkiDer).digest("hex");

function publicKeyHash(derFile: string): string {
  let key;
  try {
    key = createPrivateKey({ key: readFileSync(derFile), format: "der", type: "pkcs8" });
  } catch {
    throw new Error(`${derFile} isn't a private key in PKCS#8 DER form, which Garmin's compiler needs`);
  }
  if (key.asymmetricKeyType !== "rsa" || key.asymmetricKeyDetails?.modulusLength !== 4096) throw new Error(`${derFile} isn't an RSA 4096-bit key, the only kind Garmin takes`);
  return publicKeyHashOf(createPublicKey(key).export({ format: "der", type: "spki" }));
}

const normalId = (id: string) => id.replaceAll("-", "").toLowerCase();

interface App { dir: string; jungle: string; manifest: AppManifest }

function storeApp(target: string): App {
  const dir = resolve(target);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Error(`mj export takes an app's folder (${target} isn't one)`);
  const release = join(dir, "release.jungle"), jungle = existsSync(release) ? release : findJungle(dir);
  const manifest = readManifest(manifestPath(dir, jungle));
  if (!manifest) throw new Error(`${basename(jungle)} names no manifest that exists in ${dir}`);
  if (!manifest.products.length) throw new Error(`${manifest.path} lists no watches`);
  return { dir, jungle, manifest };
}

function otherManifestIds(app: App): { file: string; id: string }[] {
  const files = readdirSync(app.dir).filter((f) => !isTemporaryCopy(f));
  const paths = new Set([
    ...files.filter((f) => /^manifest.*\.xml$/.test(f)).map((f) => join(app.dir, f)),
    ...files.filter((f) => f.endsWith(".jungle")).map((f) => manifestPath(app.dir, join(app.dir, f))),
  ]);
  paths.delete(app.manifest.path);
  return [...paths].flatMap((path) => {
    const m = readManifest(path);
    return m ? [{ file: relative(app.dir, path), id: normalId(m.id) }] : [];
  });
}

function checkedStore(value: unknown, file: string): StoreConfig {
  const parsed = storeSchema.safeParse(value);
  if (!parsed.success) throw new Error(`${file}: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`.trim()).join("; ")}`);
  return parsed.data;
}

function readStore(dir: string): StoreConfig {
  const file = join(dir, STORE_FILE);
  if (!existsSync(file)) throw new Error(`no ${STORE_FILE} in ${dir}: run \`mj export ${dir} --setup\` once, to record its app IDs and signing key`);
  return checkedStore(JSON.parse(readFileSync(file, "utf8")), file);
}

function appTitle(app: App): string {
  const id = /^@Strings\.(\w+)$/.exec(app.manifest.name)?.[1];
  const titles = new Set<string>();
  for (const f of readdirSync(app.dir, { recursive: true, encoding: "utf8" })) {
    if (!f.endsWith(".xml") || !/^resources/.test(f)) continue;
    for (const m of readFileSync(join(app.dir, f), "utf8").replace(/<!--[\s\S]*?-->/g, "").matchAll(/<string\b([^>]*)>([^<]*)<\/string>/g)) {
      if (attrIn(m[1]!, "id") === id) titles.add(m[2]!.trim());
    }
  }
  const [title] = titles;
  if (!title || titles.size > 1) throw new Error(`${titles.size ? "the app has more than one name" : "couldn't find the app's name"} in its resources: pass --name "My App Beta" to name the beta`);
  return title;
}

function checkIdentity(app: App, config: StoreConfig, key: string) {
  const id = normalId(app.manifest.id);
  if (id !== config.prod.id) throw new Error(`${app.manifest.path} has app ID ${id}, but ${STORE_FILE} says prod is ${config.prod.id}. The store would treat it as another app: put the ID back`);
  const taken = otherManifestIds(app).find((m) => m.id === config.beta.id);
  if (taken) throw new Error(`${taken.file} has the beta's app ID: give it its own, or the two builds replace each other on a watch`);
  const signer = publicKeyHash(key);
  if (signer !== config.publicKeySha256) throw new Error(`${key} isn't the key this app is signed with (its public key is ${signer.slice(0, 16)}…, ${STORE_FILE} has ${config.publicKeySha256.slice(0, 16)}…). Garmin rejects an update signed by another key: point CIQ_KEY at the right one`);
}

export function setUpStore(target: string, betaName?: string): StoreSetup {
  const app = storeApp(target), key = existingDevKey(), file = join(app.dir, STORE_FILE);
  if (existsSync(file)) {
    const config = readStore(app.dir);
    checkIdentity(app, config, key);
    if (betaName !== undefined && betaName !== config.beta.name) throw new Error(`${file} already names the beta "${config.beta.name}": edit it there`);
    return { file, manifest: app.manifest.path, config, key, created: false };
  }
  const config = checkedStore({
    prod: { id: normalId(app.manifest.id) },
    beta: { id: randomUUID().replaceAll("-", ""), name: betaName ?? `${appTitle(app)} Beta` },
    publicKeySha256: publicKeyHash(key),
  }, file);
  checkIdentity(app, config, key);
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`, { flag: "wx" });
  return { file, manifest: app.manifest.path, config, key, created: true };
}

// monkeyc resolves a jungle's relative paths from the jungle's folder, and the default
// source and resources folders from the manifest's, so each copy sits beside its original.
function writeBetaProject(app: App, config: StoreConfig): { jungle: string; remove: () => void } {
  const strings = mkdtempSync(join(app.dir, ".mj-beta-")), copy = basename(strings);
  const jungle = join(app.dir, `${copy}.jungle`), manifestCopy = join(dirname(app.manifest.path), `${copy}.xml`);
  const remove = () => [strings, jungle, manifestCopy].forEach((p) => rmSync(p, { recursive: true, force: true }));
  try {
    writeFileSync(join(strings, "strings.xml"), `<strings>\n    <string id="MjBetaName">${config.beta.name}</string>\n</strings>\n`);
    const manifest = readFileSync(app.manifest.path, "utf8").replace(/<!--[\s\S]*?-->|<iq:application\b[^>]*>/g, (tag) => tag.startsWith("<!--") ? tag : tag
      .replace(/(\sid\s*=\s*)(?:"[^"]*"|'[^']*')/, `$1"${config.beta.id}"`)
      .replace(/(\sname\s*=\s*)(?:"[^"]*"|'[^']*')/, `$1"@Strings.MjBetaName"`));
    writeFileSync(manifestCopy, manifest);
    const lines = readFileSync(app.jungle, "utf8").split("\n").filter((line) => !/^\s*project\.manifest\s*=/.test(line));
    const names = app.manifest.products.map((p) => `${p}.resourcePath = $(${p}.resourcePath);${copy}`);
    writeFileSync(jungle, [`project.manifest = "${relative(app.dir, manifestCopy)}"`, ...lines, ...names, ""].join("\n"));
    return { jungle, remove };
  } catch (e) {
    remove();
    throw e;
  }
}

// An .iq is a 7z archive. macOS's tar is bsdtar, which reads 7z; GNU tar doesn't.
const UNPACKERS: { tool: string; args: (iq: string, dir: string) => string[] }[] = [
  { tool: "bsdtar", args: (iq, dir) => ["-xf", iq, "-C", dir] },
  ...["7zz", "7z", "7za"].map((tool) => ({ tool, args: (iq: string, dir: string) => ["x", "-y", `-o${dir}`, iq] })),
  ...(process.platform === "darwin" ? [{ tool: "tar", args: (iq: string, dir: string) => ["-xf", iq, "-C", dir] }] : []),
];

export function findUnpacker() {
  const found = UNPACKERS.find((u) => Bun.which(u.tool));
  if (!found) throw new Error("mj export opens the finished package to check it, and needs bsdtar or 7-Zip for that: install libarchive-tools (Debian, Ubuntu), libarchive (Arch) or 7-Zip");
  return found;
}

const STOP_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
// A signal that arrives while synchronous work runs is handled only once that work yields.
const signalsDelivered = () => new Promise(setImmediate);
type StopSignal = (typeof STOP_SIGNALS)[number];

const TEST_ADDRESS = /https?:\/\/(?:localhost|127\.|10\.|192\.168\.|[\w.-]*(?:staging|ngrok|\.local\b))[\w.:-]*/g;

export function checkPackage(dir: string, want: { id: string; name?: string; publicKeySha256: string; signer: string; products: string[] }): Omit<StoreExport, "env" | "iq" | "bytes" | "ms"> {
  const xml = readFileSync(join(dir, "manifest.xml"), "utf8"), manifest = readManifest(join(dir, "manifest.xml"))!;
  const id = normalId(manifest.id);
  if (id !== want.id) throw new Error(`the package has app ID ${id}, not ${want.id}`);
  if (publicKeyHashOf(readFileSync(join(dir, "dev_key.pub"))) !== want.publicKeySha256) throw new Error("the package is signed with another key");
  const listed = [...xml.matchAll(/<iq:product\b([^>]*)>/g)].map((m) => [attrIn(m[1]!, "partNumber"), attrIn(m[1]!, "filename")] as const);
  const files = new Map(listed), wanted = new Set(want.products.flatMap(partNumbersOf));
  const stray = listed.find(([part], i) => !wanted.has(part) || listed.findIndex(([p]) => p === part) !== i);
  if (stray) throw new Error(`the package lists a build that isn't for one of the app's watches: ${stray.join(" ")}`);
  const unlisted = readdirSync(dir, { recursive: true, encoding: "utf8" }).find((f) => f.endsWith(".prg") && !listed.some(([, file]) => file === f));
  if (unlisted) throw new Error(`the package holds a build its manifest doesn't list: ${unlisted}`);
  const warnings: string[] = [], addresses = new Set<string>(), prints = new Set<string>(), names = new Set<string>();
  const watches = want.products.map((device) => {
    const expected = partNumbersOf(device), parts = expected.filter((p) => files.has(p));
    if (!parts.length) throw new Error(`the package has no build for ${device}`);
    if (parts.length < expected.length) warnings.push(`${device} has ${expected.length} hardware versions and the package covers ${parts.length}: missing ${expected.filter((p) => !files.has(p)).join(", ")}`);
    for (const part of parts) {
      const file = join(dir, files.get(part)!), debug = join(dirname(file), "debug.xml");
      if (!existsSync(file)) throw new Error(`the package lists ${part} for ${device}, but its build is missing`);
      const bytes = readFileSync(file), prg = parsePrg(bytes), entry = prg.entryPoints[0];
      if (!entry || normalId(entry.uuid) !== want.id) throw new Error(`the ${device} build (${part}) has app ID ${entry?.uuid ?? "none"}, not ${want.id}`);
      if (signerOf(prg) !== want.signer) throw new Error(`the ${device} build (${part}) is signed with another key`);
      if (!isReleaseBuild(prg)) throw new Error(`the ${device} build (${part}) is a debug build`);
      if (existsSync(debug)) copyFileSync(debug, `${file}.debug.xml`);
      enrichPrg(prg, file, device);
      const label = stringResource(prg, entry.labelSym);
      if (want.name !== undefined && label !== want.name) throw new Error(`the ${device} build (${part}) is called "${label}", not "${want.name}"`);
      if (label) names.add(label);
      if (part !== parts[0]) continue;
      for (const [address] of bytes.toString("latin1").matchAll(TEST_ADDRESS)) addresses.add(address);
      for (const f of lintRelease(prg)) prints.add(`${f.at}: ${f.message}`);
      for (const f of lintStoreSize(bytes.length, loadProfile(device))) warnings.push(`${device}: ${f.message}`);
    }
    return { device, parts: parts.length };
  });
  for (const n of names) if (/\b(?:debug|test)\b/i.test(n)) warnings.push(`the app is called "${n}"`);
  if (names.size > 1) warnings.push(`the app has a different name on some watches: ${[...names].join(", ")}`);
  for (const a of addresses) warnings.push(`the app contains what looks like a test address: ${a}`);
  for (const p of prints) warnings.push(`the release build prints at ${p}`);
  const debugFiles = [...files.values()].map((f) => join(dir, dirname(f), "debug.xml")).filter(existsSync);
  if (debugFiles.some((f) => readFileSync(f, "utf8").includes(homedir()))) warnings.push("the package's debug.xml files, which Garmin gets and players don't, name folders in your home folder. Garmin's compiler writes them");
  return { id, name: [...names][0] ?? null, version: manifest.version || null, watches, warnings };
}

export async function exportForStore(target: string, env: StoreEnv): Promise<StoreExport> {
  const t0 = performance.now();
  const app = storeApp(target), config = readStore(app.dir), key = resolve(existingDevKey()), unpacker = findUnpacker();
  checkIdentity(app, config, key);
  app.manifest.products.forEach(requireDevice);
  const { entry } = app.manifest;
  if (!/^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*$/.test(entry)) throw new Error(`${app.manifest.path}: entry "${entry}" isn't a class name`);
  const outDir = join(app.dir, "bin", env), iq = join(outDir, `${entry.replace(/(?<=\w)App$/, "")}.iq`);
  rmSync(iq, { force: true });
  mkdirSync(outDir, { recursive: true });
  const building = mkdtempSync(join(outDir, "building-")), opened = mkdtempSync(join(tmpdir(), "mj-iq-"));
  let project: ReturnType<typeof writeBetaProject> | undefined;
  const cleanUp = () => {
    project?.remove();
    for (const d of [building, opened]) rmSync(d, { recursive: true, force: true });
  };
  const stop = new AbortController(), stopped = (signal: StopSignal) => stop.abort(signal);
  const throwIfStopped = () => { if (stop.signal.aborted) throw new Error("stopped"); };
  for (const s of STOP_SIGNALS) process.on(s, stopped);
  try {
    if (env === "beta") project = writeBetaProject(app, config);
    const built = join(building, basename(iq));
    const r = await runMonkeyc(app.dir, ["-e", "-r", "-f", project?.jungle ?? app.jungle, "-o", built, "-y", key], stop.signal);
    throwIfStopped();
    if (r.status !== 0 || !existsSync(built)) throw new ExportBuildError(diagnostics(r.raw, r.status).errors, r.raw);
    const x = spawnSync(unpacker.tool, unpacker.args(built, opened), { encoding: "utf8" });
    if (x.status !== 0) throw new Error(`${unpacker.tool} couldn't open the package: ${x.stderr || x.error?.message}`);
    const checked = checkPackage(opened, { id: config[env].id, name: env === "beta" ? config.beta.name : undefined, publicKeySha256: config.publicKeySha256, signer: keySigner(key), products: app.manifest.products });
    if (otherManifestIds(app).some((m) => m.id === config.prod.id)) checked.warnings.push("another manifest in this folder has the prod app ID: copying that build to a watch replaces the store's app and can lose its saved data");
    await signalsDelivered();
    throwIfStopped();
    const bytes = statSync(built).size;
    renameSync(built, iq);
    return { env, iq, bytes, ms: Math.round(performance.now() - t0), ...checked };
  } finally {
    await signalsDelivered();
    cleanUp();
    for (const s of STOP_SIGNALS) process.off(s, stopped);
    if (stop.signal.aborted) process.exit(128 + constants.signals[stop.signal.reason as StopSignal]);
  }
}

export function uploadSteps(e: StoreExport): string {
  const beta = e.env === "beta", file = relative(process.cwd(), e.iq);
  return `to upload it (mj never does):
  1. Sign in at https://apps.garmin.com/en-US/developer/upload. For an update, open the app's own page in your
     developer dashboard and upload a new version there.
  2. Choose ${file.startsWith("..") ? e.iq : file}, and type its version on the form: Garmin asks for it there.
  3. On the first upload, ${beta ? 'tick "Beta App". Only your account sees a beta, and it can\'t be turned into the public app.' : 'leave "Beta App" unticked. Garmin reviews it before it goes public.'}
  4. Add the pictures: up to 5 screenshots under 150 KB each, a 500x500 icon and a 1440x720 hero picture. Check them first
     with mj export --pictures DIR.
  5. ${beta ? "Install it from the store on your watch, then check settings and saved data across an update." : "For a free app, set no price. Say in the description what differs between watches."}
Don't copy a build with this app ID to a watch that has the store's version: they are signed differently, and it can
lose the app's saved data.`;
}
