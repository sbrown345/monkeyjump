---
name: delete-comment
description: Sweep monkeyjump's code comments. Label each one (tautology, stale, excuse, external fact, rationale, decision, contract, directive), delete the ones that earn no place, move the rest into names, types, fixtures, issues or the README, and lower the comment ratchet. Use for /delete-comment, "clean up comments", or "comment sweep", on the whole repo or given paths.
metadata:
  internal: true
---

# Delete comments

AGENTS.md's "Comments" section says which comments stay. `test/comments.test.ts` keeps the count from
growing. This skill is the sweep that brings it down. Arguments, if any, are the paths to sweep; with
none, sweep the whole repo.

The tools do the work, so every step can be rerun:

- `tools/comments.ts` lists comments, deletes a list of them and verifies a change touched only comments.
- `.claude/skills/delete-comment/triage.ts` numbers and shards the comments, then checks and merges the
  verdicts.
- `.claude/skills/delete-comment/recipe.md` is what each reviewer follows.

## Steps

1. **Start clean.** Work in a worktree on a branch of its own (other threads share the main checkout).
   `git status` must be clean there. Note the probe build id:
   `bun -e 'import { genProbeSource } from "./src/probe/gen.ts"; console.log(genProbeSource().match(/const BUILD = "([0-9a-f]*)"/)[1])'`.

2. **Shard.** `bun .claude/skills/delete-comment/triage.ts shard out/comments/<date> [paths...]`.
   Shards hold whole files, about 180 comments each.

3. **Label.** Give each shard to a reviewer (one subagent per shard, run in parallel). Each one reads
   `recipe.md` in full, inspects only, and writes `shard-N.out.jsonl` beside its shard.
   Then `bun .claude/skills/delete-comment/triage.ts merge out/comments/<date>`. It fails unless every
   comment has exactly one valid verdict. Read the reviewers' "didn't fit" notes before going on.

4. **Delete.** From `triage.jsonl`, take the `delete` rows and the `readme` rows whose text the README
   already holds. Leave out anything whose `why` says `probe input`. Then:
   - `bun tools/comments.ts --delete <list.jsonl>` (it skips any comment no longer at its line)
   - `bun tools/comments.ts --verify` must print "only comments changed"
   - `bun tools/comments.ts --write-baseline`, `bunx tsc --noEmit -p .`, `bun run test`
   - the probe build id must match step 1

   Commit.

5. **Code the comments pointed at.** A stale comment often sits on dead code, and an excuse on a small
   bug. Remove the dead code and fix bugs that take a few lines, each with its proof (tsc, tests, or a
   `mj diff` run). Commit separately from step 4.

6. **Trim and reshape.** `trim` rows: edit the comment down to `target`. `reshape` rows: make the rename,
   type, constant or extraction, then delete the comment. Behaviour must not change. Skip a reshape that
   sprawls past its value and say why. Commit by area.

7. **Fixtures.** For each `fixture` row, add its case to `fixtures/semantics`, run
   `bun src/cli.ts diff fixtures/semantics/bin/Sem.prg` (one Garmin run at a time; it waits on
   `mj-garmin-lock` in `os.tmpdir()`), and save Garmin's output to `expected-garmin.txt`. Once a case passes against
   Garmin, its comment can shrink to what the fixture doesn't say. If Garmin disagrees with the comment,
   the comment was stale. Check whether the VM is wrong too.

8. **Issues.** Draft each `issue` row (title, the code, the failure, the fix) in
   `out/comments/<date>/issues.md`. Filing on GitHub posts publicly, so ask the user first. Delete an
   excuse comment once its issue exists.

9. **Report.** Give comments and lines removed, what got skipped and why, the build id before and
   after, and the test results. Name the commits.

## Don't

- Don't sweep `src/probe/gen.ts` templates or bench sources unless a probe rebuild is planned: their
  text feeds the build id, and runs from different builds don't merge.
- Don't let reviewers edit: one writer per worktree.
- Don't write a shorter excuse in place of a deleted one.
