import type { Change } from './keyed-differences.js';
import type { ChangeTest } from './loss-path.js';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A difference where the entry that went held `value` at `field`. */
export function wentWith(field: string, value: unknown): ChangeTest {
    return ({ was }: Change) => isRecord(was) && was[field] === value;
}

/** A difference where the entry that came holds `value` at `field`. */
export function cameWith(field: string, value: unknown): ChangeTest {
    return ({ now }: Change) => isRecord(now) && now[field] === value;
}

/** The pairs a side holds: itself when it is one, its entries when it is a list of them. */
function pairsOf(side: unknown): string[][] {
    if (!Array.isArray(side)) {
        return [];
    }

    return typeof side[0] === 'string'
        ? [side.map(String)]
        : side.filter((entry) => Array.isArray(entry)).map((entry) => entry.map(String));
}

/** A difference where what went held a header named `name`, whatever its case. */
export function headerWent(name: string): ChangeTest {
    return ({ was }: Change) => pairsOf(was).some(([key = '']) => key.toLowerCase() === name);
}

/** A difference where what came holds a header named `name`, whatever its case. */
export function headerCame(name: string): ChangeTest {
    return ({ now }: Change) => pairsOf(now).some(([key = '']) => key.toLowerCase() === name);
}
