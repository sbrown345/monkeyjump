import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  spaces: defineTable({
    secret: v.string(),
    version: v.number(),
  }).index("by_secret", ["secret"]),

  devices: defineTable({
    spaceId: v.id("spaces"),
    token: v.string(),
    name: v.string(),
  }).index("by_token", ["token"]),

  pairings: defineTable({
    code: v.string(),
    pollToken: v.string(),
    expiresAt: v.number(),
    deviceToken: v.optional(v.string()),
  })
    .index("by_code", ["code"])
    .index("by_pollToken", ["pollToken"]),

  items: defineTable({
    spaceId: v.id("spaces"),
    key: v.string(),
    value: v.any(),
    version: v.number(),
  })
    .index("by_space_key", ["spaceId", "key"])
    .index("by_space_version", ["spaceId", "version"]),
});
