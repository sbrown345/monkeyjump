// Longer than any wait for a compiler slot: other checkouts' builds share them (src/build/slots.ts).
export const HUNG_TEST_MS = 15 * 60_000;
// Shorter, so that the wait's own message is what you read.
export const HUNG_WAIT_MS = 10 * 60_000;
