import type { PartLine } from './file-part.js';

/** What makes two lines the same one: a secret line never equals a plain one of the same text. */
const KEYS = new WeakMap<readonly PartLine[], string[]>();

/** The keys of a list of lines, worked out once per list: the same list is compared many times. */
export function lineKeys(lines: readonly PartLine[]): string[] {
    const known = KEYS.get(lines);

    if (known !== undefined) {
        return known;
    }

    const keys = lines.map(lineKey);

    KEYS.set(lines, keys);

    return keys;
}

export function lineKey({ text, secret }: PartLine): string {
    return `${secret === true ? 's' : 'p'}${text}`;
}
