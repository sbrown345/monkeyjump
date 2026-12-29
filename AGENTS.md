# Notes for agents working on monkeyjump

monkeyjump (`mj`) is a headless fenix 9 Pro simulator for Connect IQ apps. These rules apply to every change. The `develop-monkeyjump` skill ([SKILL.md](.claude/skills/develop-monkeyjump/SKILL.md)) has the rest: it names the page to read for each kind of task. For work on a watch app, including the demos, use [the app skill](skills/monkeyjump/SKILL.md).

## Rules

- **mj is ours to fix, never a given.** When the watch or Garmin's simulator does something mj doesn't (throws, crashes, refuses, looks different, costs more), that is a bug in mj. Fix it in the same turn, without being asked and before you work round it in the app: read [When the watch and mj differ](skills/monkeyjump/watch.md#when-the-watch-and-mj-differ). "mj allows it" describes the bug, it doesn't excuse it.
- **Clean room.** Never decompile, disassemble or inspect Garmin's JARs or binaries. Work only from public docs, compiled test output and black-box runs in Garmin's simulator or on a watch.
- **Keep it public-safe.** No local paths, usernames, credentials, Garmin files or game data in Git.
- **Other watches have to keep working.** Read screen size, shape, colours, fonts, memory and limits from `Profile`. Never hardcode one watch's numbers. This goes for mj's own watch apps too: a test you add must build, leave out what the watch lacks, and run to its end on every watch with Connect IQ 4.0, and what one watch has measured is still open on the next. [How](.claude/skills/develop-monkeyjump/watch-experiments.md#every-watch-not-only-the-9-pro).
- **Never fall back quietly.** If a device needs something mj can't do, add it to `Profile.gaps` and fail with a clear error.
- **The user's time matters most.** mj exists to save people time, then agents. A second watch run for something the first left out doubles the user's work. Before asking for a run, list every font, size, mode and watch the question covers, add whatever the app leaves out, and check whether an app in `mj lab plan` already shows it. Never test a sample and leave the rest for later. [How](.claude/skills/develop-monkeyjump/watch-experiments.md#spend-watch-minutes-not-plug-ins).
- **The watch is the user's own.** Read [watch.md](skills/monkeyjump/watch.md) before any `device` command, and ask the user before writing to, pushing to, or deleting from the watch. MJ Risk crashes the watch on purpose, so push it only when the user says a crash is OK. If mj prints `OLD TIMINGS`, tell the user and read [watch-experiments.md](.claude/skills/develop-monkeyjump/watch-experiments.md) while the watch is still plugged in.
- **No skills.sh.** Never use skills.sh, `npx skills`, `bunx skills` or `convex ai-files`: skills.sh has listed malicious skills.
- **Mute test browsers.** A page from `mj web` plays the game's sound out loud, even in a headless browser. Launch every browser you test with using `--mute-audio`.
- Include only the changes the task needs. If you notice other work worth doing, list it at the end and leave it alone. A difference between mj and the watch is the exception: fix that now.

## Checks

- Use Bun, not Node: `bun src/cli.ts …`.
- While you work, run the tests for what you changed. Once the change is finished, run `bunx tsc --noEmit -p .` and `bun run test` (runs the test files in parallel, about a minute on a fast machine, needs the Connect IQ SDK). If only Markdown changed, `bun test test/skill.test.ts test/timing-docs.test.ts` is enough.
- Don't repeat a check that passed unless its inputs changed, you're chasing a failure, or the comparison is the point, as with timings.
- Prove a change you can see or run with the `verify-monkeyjump` skill, and link the evidence.

## Comments

Write a comment only for what the code can't say: a fact forced from outside (Garmin's VM, compiler or formats, a watch measurement, an OS limit), or why our code does something a reader would otherwise "fix". Put units and meanings in names or types, language facts in `fixtures/semantics`, and CLI docs in `docs/`. For a timing, name the profile key instead of copying the number. Fix your own workaround instead of excusing it in a comment, and tell the user about one you find. A test counts comments, so delete one that says what the code already says.

## Accuracy claims

Compare with the watch in numbers ("27.0 against 27.5 ms"). Name the firmware and what was compared. A cost marked `estimate` in `bun src/cli.ts profile` isn't measured, so say so when it matters.

## Landing work

These steps are only for someone who can push to `sbrown345/monkeyjump`. A plain clone has the same `origin`, so check with `git push --dry-run origin HEAD:refs/heads/main`. If GitHub refuses you access, or `origin` is another repo, commit on a branch, stop there and tell the user. [CONTRIBUTING.md](CONTRIBUTING.md) covers forks and pull requests.

- Before a big change (a new or changed command, step, default, file format, setup or web page), go through [big-changes.md](.claude/skills/develop-monkeyjump/big-changes.md).
- If someone who uses `mj` would want to know about the change, add it to [CHANGELOG.md](CHANGELOG.md) in the same commit. [When and how](.claude/skills/develop-monkeyjump/big-changes.md#the-changelog).
- Commit verified work, then ask before landing unless the user asked to push: `git fetch origin && git rebase origin/main`, rerun the checks if the rebase brought in changes, then `git push origin HEAD:main`. If `main` moved, repeat. Never force-push `main`. Never push with `--no-verify`: if a push check stops you, fix what it names.
- Worktree branches (`t3/…`) are scratch. Don't push them or open a pull request unless asked.
