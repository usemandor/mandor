/**
 * Twenty thousand objects one inside the next, under a key that is a number: a text `JSON.parse`
 * reads and `JSON.stringify` overflows the stack on.
 */
export const DEEP_JSON = `${'{"1":'.repeat(20_000)}0${'}'.repeat(20_000)}`;
