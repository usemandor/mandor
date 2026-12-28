import { visit } from 'jsonc-parser';

import { namedRefsWritten } from './named-refs.js';

/** Where a value sits in the text. */
type Written = { offset: number; length: number };

/** Where the `$ref`s of the given paths write their value. */
function valuesAt(text: string, paths: Set<string>): Written[] {
    const found: Written[] = [];

    visit(text, {
        onLiteralValue: (_value: unknown, offset, length, ...place) => {
            // The path of the value is the last thing the parser says of it.
            const pathOf = place[2];

            if (paths.has(JSON.stringify(pathOf()))) {
                found.push({ offset, length });
            }
        },
    });

    return found;
}

/** The schema text with every `$ref` that calls `from` calling `to`, the rest as written. */
export function withRefRenamed(text: string, from: string, to: string): string {
    const calls = namedRefsWritten(text).filter((ref) => ref.name === from);

    if (calls.length === 0) {
        return text;
    }

    const paths = new Set(calls.map((ref) => JSON.stringify([...ref.path, '$ref'])));
    const called = JSON.stringify(to);

    // From the last one, so what is changed moves no offset still to be used.
    return valuesAt(text, paths).reduceRight(
        (now, { offset, length }) => now.slice(0, offset) + called + now.slice(offset + length),
        text,
    );
}
