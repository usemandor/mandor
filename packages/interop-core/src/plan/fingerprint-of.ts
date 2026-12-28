/**
 * The fingerprint of what an import owns: one hash over the content, so the next import can
 * tell "this item is exactly what I wrote" from "somebody edited it since". The writer of the
 * item and the reader of the workspace must build this from the same keys, or every item reads
 * as drifted forever.
 *
 * FNV-1a over the stable form, sixty-four bits, no runtime imports: this runs wherever the
 * plan does — main, the renderer that draws it, and the MCP host later — and it is a change
 * detector, not a cipher. Accidental drift is what it must catch, and sixty-four bits say
 * nothing drifts unnoticed.
 */
import { isRecord } from '../ir/is-record.js';

/** The offset basis, `0xcbf29ce484222325`, as four words of sixteen bits, the low one first. */
const OFFSET_BASIS = [0x2325, 0x8422, 0x9ce4, 0xcbf2] as const;

/** The low word of the prime, `0x100000001b3`; its other bit adds the hash shifted forty. */
const PRIME_LOW = 0x1b3;

/** Freezes arrays and objects into one shape, whatever order the keys arrived in. */
function stable(value: unknown): unknown {
    if (Array.isArray(value)) {
        return value.map((each) => stable(each));
    }

    if (isRecord(value)) {
        const clean: Record<string, unknown> = {};

        for (const key of Object.keys(value).toSorted()) {
            clean[key] = stable(value[key]);
        }

        return clean;
    }

    return value;
}

export function fingerprintOf(content: Record<string, unknown>): string {
    return fnv1a(JSON.stringify(stable(content)));
}

/**
 * Sixty-four bits multiplied by hand in four words: a `BigInt` per character costs seconds on
 * the texts a document brings.
 */
function fnv1a(written: string): string {
    let [a, b, c, d]: [number, number, number, number] = [...OFFSET_BASIS];

    for (let index = 0; index < written.length; index += 1) {
        a ^= written.charCodeAt(index);

        const first = a * PRIME_LOW;
        const second = b * PRIME_LOW + (first >>> 16);
        const third = c * PRIME_LOW + (a << 8) + (second >>> 16);

        d = (d * PRIME_LOW + (b << 8) + (third >>> 16)) & 0xffff;
        a = first & 0xffff;
        b = second & 0xffff;
        c = third & 0xffff;
    }

    return [d, c, b, a].map((word) => word.toString(16).padStart(4, '0')).join('');
}
