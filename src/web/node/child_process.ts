function noProcesses(): never {
  throw new Error("a web page can't run programs");
}

export { noProcesses as execFileSync, noProcesses as spawnSync };
