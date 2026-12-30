import { visit } from 'jsonc-parser';

import { namesWritten } from './named-refs.js';

/** Where a value sits in the text, and what is written there instead. */
type Written = { offset: number; length: number; value: string };

/** Where the values of the given paths are written. */
function valuesAt(text: string, paths: ReadonlyMap<string, string>): Written[] {
    const found: Written[] = [];

    visit(text, {
        onLiteralValue: (_value: unknown, offset, length, ...place) => {
            // The path of the value is the last thing the parser says of it.
            const pathOf = place[2];

            const value = paths.get(JSON.stringify(pathOf()));

            if (value !== undefined) {
                found.push({ offset, length, value });
            }
        },
    });

    return found;
}

/**
 * The schema text with every `$ref` that calls one of the names, and every mapping to one,
 * calling what `names` gives it, the rest as written. All at once: a name another takes is not renamed twice.
 */
export function withRefsRenamed(text: string, names: ReadonlyMap<string, string>): string {
    const called = new Map(
        namesWritten(text).flatMap(({ path, name }) => {
            const to = names.get(name);

            return to === undefined || to === name
                ? []
                : [[JSON.stringify(path), JSON.stringify(to)] as const];
        }),
    );

    if (called.size === 0) {
        return text;
    }

    // From the last one, so what is changed moves no offset still to be used.
    return valuesAt(text, called).reduceRight(
        (now, { offset, length, value }) =>
            now.slice(0, offset) + value + now.slice(offset + length),
        text,
    );
}

/** The schema text with every `$ref` that calls `from` calling `to`, the rest as written. */
export function withRefRenamed(text: string, from: string, to: string): string {
    return withRefsRenamed(text, new Map([[from, to]]));
}
