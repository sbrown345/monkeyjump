import type { VerifySpec } from "../../src/tools/verify-run.ts";

export default {
  invariants: { "the dial shows 0 to 3": (read) => (read("view.mDial") as number) < 4 },
} satisfies VerifySpec;
