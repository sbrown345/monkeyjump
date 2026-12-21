# Contributing

monkeyjump is a personal project. Issues and pull requests are welcome, but I may not get to them, so feel free to fork it and take it your own way.

## Rules

- **Clean room.** Never decompile, disassemble or inspect Garmin's JARs or binaries. Work only from public docs, compiled test output and black-box runs in Garmin's simulator or on a watch. A pull request that relies on anything else can't be merged.
- **Garmin's simulator is the reference** for language behaviour. Pin a difference with a line in `fixtures/semantics`, as AGENTS.md describes.
- **No Garmin files in the repo.** No SDK files, device files or fonts, and no game data from other apps.
- **Measured numbers come from a watch.** Say which watch and firmware a timing is from.

[AGENTS.md](AGENTS.md) has the setup and checks.
