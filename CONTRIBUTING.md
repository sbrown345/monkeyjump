# Contributing

Bug reports, fixes and new watch facts are welcome. Open an issue first for anything larger than a fix, so we can agree on the approach before you spend time on it.

## Setup

Follow the README's [Quick start](README.md#quick-start): Bun, Java, the Connect IQ SDK and the fēnix 9 Pro 51 mm device files from Garmin's SDK Manager. The device files need a Garmin account, so most tests run only on a machine set up this way.

## Before you open a pull request

```sh
bunx tsc --noEmit -p .
bun run test
```

CI on pull requests runs the typecheck and the tests that don't need Garmin's SDK. Run the full suite locally.

## Rules

- **Clean room.** Never decompile, disassemble or inspect Garmin's JARs or binaries. Work only from public docs, compiled test output and black-box runs in Garmin's simulator or on a watch. A pull request that relies on anything else can't be merged.
- **Garmin's simulator is the reference** for language behaviour. Pin a difference with a line in `fixtures/semantics`, as AGENTS.md describes.
- **No Garmin files in the repo.** No SDK files, device files or fonts, and no game data from other apps.
- **Measured numbers come from a watch.** Say which watch and firmware a timing is from.

[AGENTS.md](AGENTS.md) has the rest: comments, other devices, and how watch experiments are batched. It's written for coding agents, and it applies to people too.
