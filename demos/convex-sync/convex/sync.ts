import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { spaceFor } from "./pairing";

async function spaceOfDevice(ctx: QueryCtx, token: string): Promise<Id<"spaces"> | null> {
  const d = await ctx.db.query("devices").withIndex("by_token", (q) => q.eq("token", token)).unique();
  return d?.spaceId ?? null;
}

async function setItems(ctx: MutationCtx, spaceId: Id<"spaces">, items: Record<string, unknown>) {
  const space = (await ctx.db.get(spaceId))!;
  let version = space.version;
  for (const [key, value] of Object.entries(items)) {
    version++;
    const existing = await ctx.db.query("items").withIndex("by_space_key", (q) => q.eq("spaceId", spaceId).eq("key", key)).unique();
    if (value === null) {
      if (existing) await ctx.db.patch(existing._id, { value: null, version });
    } else if (existing) await ctx.db.patch(existing._id, { value, version });
    else await ctx.db.insert("items", { spaceId, key, value, version });
  }
  await ctx.db.patch(spaceId, { version });
  return version;
}

export const pull = internalQuery({
  args: { token: v.string(), since: v.number(), limit: v.number() },
  handler: async (ctx, { token, since, limit }) => {
    const spaceId = await spaceOfDevice(ctx, token);
    if (!spaceId) return null;
    const space = (await ctx.db.get(spaceId))!;
    const changed = await ctx.db
      .query("items")
      .withIndex("by_space_version", (q) => q.eq("spaceId", spaceId).gt("version", since))
      .take(limit + 1);
    return { version: space.version, items: changed.slice(0, limit).map(({ key, value, version }) => ({ key, value, version })), more: changed.length > limit };
  },
});

export const push = internalMutation({
  args: { token: v.string(), items: v.record(v.string(), v.any()) },
  handler: async (ctx, { token, items }) => {
    const spaceId = await spaceOfDevice(ctx, token);
    if (!spaceId) return null;
    return { version: await setItems(ctx, spaceId, items) };
  },
});

export const webList = internalMutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const space = await spaceFor(ctx, secret);
    const items = await ctx.db.query("items").withIndex("by_space_key", (q) => q.eq("spaceId", space._id)).collect();
    const devices = await ctx.db.query("devices").filter((q) => q.eq(q.field("spaceId"), space._id)).collect();
    return {
      version: space.version,
      items: items.filter((i) => i.value !== null).map(({ key, value, version }) => ({ key, value, version })),
      devices: devices.map((d) => d.name),
    };
  },
});

export const webSet = internalMutation({
  args: { secret: v.string(), key: v.string(), value: v.any() },
  handler: async (ctx, { secret, key, value }) => {
    const space = await spaceFor(ctx, secret);
    return { version: await setItems(ctx, space._id, { [key]: value }) };
  },
});
