import { v } from "convex/values";
import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;
const PAIRING_TTL_MS = 10 * 60_000;

export function randomString(alphabet: string, length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}
export const newToken = () => randomString("abcdefghijklmnopqrstuvwxyz0123456789", 32);

export async function spaceFor(ctx: MutationCtx, secret: string) {
  const found = await ctx.db.query("spaces").withIndex("by_secret", (q) => q.eq("secret", secret)).unique();
  if (found) return found;
  const id = await ctx.db.insert("spaces", { secret, version: 0 });
  return (await ctx.db.get(id))!;
}

export const start = internalMutation({
  args: {},
  handler: async (ctx) => {
    const code = randomString(CODE_ALPHABET, CODE_LENGTH);
    const pollToken = newToken();
    const expiresAt = Date.now() + PAIRING_TTL_MS;
    await ctx.db.insert("pairings", { code, pollToken, expiresAt });
    return { code, pollToken, expiresAt };
  },
});

export const poll = internalQuery({
  args: { pollToken: v.string() },
  handler: async (ctx, { pollToken }) => {
    const p = await ctx.db.query("pairings").withIndex("by_pollToken", (q) => q.eq("pollToken", pollToken)).unique();
    if (!p) return { status: "unknown" as const };
    if (p.deviceToken) return { status: "paired" as const, token: p.deviceToken };
    if (p.expiresAt < Date.now()) return { status: "expired" as const };
    return { status: "pending" as const };
  },
});

export const confirm = internalMutation({
  args: { code: v.string(), secret: v.string(), deviceName: v.string() },
  handler: async (ctx, { code, secret, deviceName }) => {
    const p = await ctx.db.query("pairings").withIndex("by_code", (q) => q.eq("code", code.replace(/[^A-Z0-9]/gi, "").toUpperCase())).unique();
    if (!p || p.expiresAt < Date.now()) return { ok: false as const, error: "That code has expired. Start pairing again on the watch." };
    if (p.deviceToken) return { ok: false as const, error: "That watch is already linked." };
    const space = await spaceFor(ctx, secret);
    const token = newToken();
    await ctx.db.insert("devices", { spaceId: space._id, token, name: deviceName });
    await ctx.db.patch(p._id, { deviceToken: token });
    return { ok: true as const };
  },
});
