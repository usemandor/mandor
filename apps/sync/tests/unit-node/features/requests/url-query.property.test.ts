import type { RequestLine } from '@mandor/schema';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
    composeUrlOf,
    splitUrlOf,
} from '../../../../src/renderer/features/requests/lib/url-query.js';

/** A fixed seed, so a property does not turn red without a change in the code. */
const FUZZ = { numRuns: 3_000, seed: 20_261_217 };

const URL = 'http://h/p';

const KEYS = ['a', 'b', 'page', 'q', '', 'a=b'];
const VALUES = ['', '1', '2', 'x&y', '{{v}}', 'a=b', '%20', '+', 'ñ'];

/** The rows of a request: repeated keys, rows switched off, and what the bar never shows. */
const rowsArbitrary: fc.Arbitrary<RequestLine[]> = fc.array(
    fc.record({
        description: fc.constantFrom(undefined, 'uno', 'dos'),
        enabled: fc.boolean(),
        key: fc.constantFrom(...KEYS),
        required: fc.constantFrom(undefined, true),
        schema: fc.constantFrom(undefined, '{"type":"string"}'),
        value: fc.constantFrom(...VALUES),
    }),
    { maxLength: 7 },
);

/** Whether the bar has no way to show the row, said apart from the code it checks. */
function isUnseen(row: RequestLine): boolean {
    return !row.enabled || `${row.key}${row.value}` === '';
}

const EDIT_TEXTS = ['a', 'b', '=', '&', '?', 'x', '1', '%', ' ', '&&', 'a=1'];

type Edit = { at: number; cut: number; text: string };

const editsArbitrary = fc.array(
    fc.record({
        at: fc.nat(),
        cut: fc.nat({ max: 4 }),
        text: fc.constantFrom('', ...EDIT_TEXTS),
    }),
    { maxLength: 3, minLength: 1 },
);

function edited(text: string, edits: readonly Edit[]): string {
    return edits.reduce((current, edit) => {
        const at = edit.at % (current.length + 1);

        return current.slice(0, at) + edit.text + current.slice(at + edit.cut);
    }, text);
}

/** What the bar did before it knew about rows: the whole query, again, from the text. */
function splitAnew(text: string): { query: RequestLine[]; url: string } {
    const at = text.indexOf('?');

    if (at === -1) {
        return { query: [], url: text };
    }

    const query = text
        .slice(at + 1)
        .split('&')
        .filter((pair) => pair !== '')
        .map((pair) => {
            const equals = pair.indexOf('=');

            return {
                enabled: true,
                key: equals === -1 ? pair : pair.slice(0, equals),
                value: equals === -1 ? '' : pair.slice(equals + 1),
            };
        });

    return { query, url: text.slice(0, at) };
}

/** A row the bar can spell and read back as it was: one the same key does not repeat, nor an `=` or `&` break. */
function isEditable(rows: readonly RequestLine[], row: RequestLine): boolean {
    return (
        !isUnseen(row) &&
        !row.key.includes('=') &&
        !row.value.includes('&') &&
        rows.filter((each) => each.key === row.key).length === 1
    );
}

describe('the rows the url bar leaves', () => {
    it('are the same rows, by reference and in the same order, when the line says what it said', async () => {
        await fc.assert(
            fc.property(rowsArbitrary, (rows) => {
                const { query, url } = splitUrlOf(composeUrlOf(URL, rows), rows);

                expect(url).toBe(URL);
                expect(query).toHaveLength(rows.length);
                rows.forEach((row, at) => {
                    expect(query[at]).toBe(row);
                });
            }),
            FUZZ,
        );
    });

    it('spell, once composed again, what was written, and keep every row it does not show as it was', async () => {
        await fc.assert(
            fc.property(rowsArbitrary, editsArbitrary, (rows, edits) => {
                const text = edited(composeUrlOf(URL, rows), edits);
                const { query, url } = splitUrlOf(text, rows);
                const anew = splitAnew(text);

                expect(composeUrlOf(url, query)).toBe(composeUrlOf(anew.url, anew.query));
                expect(url).toBe(anew.url);

                const unseen = rows.filter(isUnseen);
                const kept = query.filter(isUnseen);

                expect(kept).toHaveLength(unseen.length);
                unseen.forEach((row, at) => {
                    expect(kept[at]).toBe(row);
                });
            }),
            FUZZ,
        );
    });

    it('are the same rows again when the line is erased and spelled back, with the rows it let go', async () => {
        await fc.assert(
            fc.property(rowsArbitrary, (all) => {
                const rows = all.filter(
                    (row) => !row.key.includes('=') && !row.value.includes('&'),
                );
                const erased = splitUrlOf(URL, rows, []);
                const back = splitUrlOf(composeUrlOf(URL, rows), erased.query, erased.gone);

                expect(back.query.filter((row) => !isUnseen(row))).toEqual(
                    rows.filter((row) => !isUnseen(row)),
                );
                expect(back.query.filter(isUnseen)).toEqual(rows.filter(isUnseen));
                expect(back.gone).toEqual([]);
            }),
            FUZZ,
        );
    });

    it('keep what the other rows carry when the value of one of them is edited', async () => {
        await fc.assert(
            fc.property(rowsArbitrary, fc.nat(), (rows, pick) => {
                const shown = rows.filter((row) => isEditable(rows, row));
                const row = shown[pick % Math.max(shown.length, 1)];

                if (row === undefined) {
                    return;
                }

                const longer = rows.map((each) =>
                    each === row ? { ...each, value: `${each.value}z` } : each,
                );
                const { query } = splitUrlOf(composeUrlOf(URL, longer), rows);

                expect(query).toHaveLength(rows.length);
                rows.forEach((each, at) => {
                    expect(query[at]).toEqual(
                        each === row ? { ...row, value: `${row.value}z` } : each,
                    );
                });
            }),
            FUZZ,
        );
    });
});
