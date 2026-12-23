# Comment triage recipe

Label every comment in your shard so the sweep can delete what earns no place and keep what the
simulator depends on. Change no repo file. Write only your `.out.jsonl`.

monkeyjump mirrors behaviour of Garmin's VM, compiler, PRG format and the real watch, measured in
Garmin's simulator and on the watch, so many of its comments are facts nothing else records. Read
AGENTS.md first, its "Comments" section above all.

## Input

A JSONL shard: `{id, file, line, endLine, kind, text, code}`. `kind` is `block` (own-line, consecutive
lines merged), `trailing` (after code on its line) or `template` (a `//` inside a template string, i.e.
a comment in generated Monkey C). `code` is the next code line, or the line itself for trailing ones.
Open the file whenever `code` alone doesn't settle it.

## Categories (one per comment)

- `tautology`: says what the code beside it says. Section banners count.
- `stale`: false today, or history the code doesn't need. Check claims: grep named symbols, compare
  numbers with `profiles/<device>.json`.
- `excuse`: defends a shortcut in our code that should be fixed instead.
- `external`: forced by what we can't reshape: Garmin's compiler, VM, PRG format, SDK or simulator, the
  watch's measured behaviour, OS or file-format limits.
- `rationale`: why our own code does something a reader would otherwise "fix" (a guard that looks
  redundant, an order that matters). Not forced from outside, not something a name could say.
- `decision`: a design choice spanning modules. Check `docs/` first; it usually holds these.
- `contract`: a public interface: CLI or step-script syntax, units or meaning of an
  exported field.
- `directive`: text tools need (`GENERATED ... Do not edit`, `@ts-...`, a license), or text that feeds
  something (a comment hashed into a build id).

## Actions (one per comment)

- `delete`: tautology, stale, or anything the file and symbol names already say.
- `keep`: has to stay as prose next to the code.
- `trim`: keep part of it. `target` is the text that stays (for a banner plus a fact, or a rule plus a
  copied number: keep the rule, name the profile key, drop the number).
- `reshape`: the content belongs in a name, type, constant or extracted function. `target` is the change.
- `fixture`: a Garmin language or VM fact a line in `fixtures/semantics` could pin. `target` is the one-line
  Monkey C case. Not for: fatal errors (one crash ends the fixture app), behaviour where the watch and
  Garmin's simulator differ (the fixture checks against Garmin's), timings, file formats.
- `issue`: an excuse, or a stale comment over a real bug. `target` is the issue title.
- `readme`: a contract the docs hold or should. `target` is the page in `docs/` and its section. If the docs already
  says it, this means delete.

## Fences

- Comments in `src/probe/gen.ts` templates and in the bench sources listed in `src/lab/benches.ts` feed the
  probe's build id. Label them, but say `probe input` in `why`; the sweep leaves them unless a probe
  rebuild is planned.
- Generated Monkey C in `lab/` (FuzzWatch.mc, Hunt.mc) comes from templates in `src/tools/`; point
  `why` at the template.
- Invent nothing. A claim you can't confirm is `stale` with the reason, or `keep` if it's external and
  plausible.

## Output

`<shard>.out.jsonl` next to the shard: one line per input id, every id exactly once.

`{"id":"c12","cat":"external","action":"keep","target":"","why":"Garmin compiler emits self.x for bare x"}`

`why` is under 100 characters. `target` is "" unless the action needs it. Reply with counts per
category and action and anything that didn't fit this recipe.
