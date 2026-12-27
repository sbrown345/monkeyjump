export const files = new Map<string, Uint8Array>();

function noFiles(): never {
  throw new Error("a web page has no file system");
}
export const renameSync = noFiles;

export const existsSync = (path: string) => files.has(path) || readdirSync(path).length > 0;

export function readFileSync(path: string, encoding?: "utf8"): Uint8Array | string {
  const file = files.get(path);
  if (!file) throw new Error(`${path} isn't in this page`);
  return encoding ? new TextDecoder().decode(file) : file;
}

export const readdirSync = (dir: string) => [...files.keys()].filter((f) => f.startsWith(`${dir}/`)).map((f) => f.slice(dir.length + 1));

export { noFiles as chmodSync, noFiles as linkSync, noFiles as mkdirSync, noFiles as mkdtempSync, noFiles as realpathSync, noFiles as rmSync, noFiles as statSync, noFiles as writeFileSync };
