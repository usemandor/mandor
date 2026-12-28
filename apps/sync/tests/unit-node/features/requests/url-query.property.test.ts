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

/** With no fragment, with one, and with a `#` that is part of a variable name. */
const urlArbitrary = fc.constantFrom(URL, `${URL}#top`, `${URL}/{{a#b}}`, `${URL}#/r?s=1`);

const KEYS = ['a', 'b', 'page', 'q', '', 'a=b'];
const VALUES = ['', '1', '2', 'x&y', '{{v}}', 'a=b', '%20', '+', 'ñ', 'c#', '{{a#b}}'];

/** The rows of a request: repeated keys, rows switched off, and what the bar never shows. */
const rowsArbitrary: fc.Arbitrary<RequestLine[]> = fc.array(
    fc
        .record({
            bare: fc.constantFrom(undefined, true),
            description: fc.constantFrom(undefined, 'uno', 'dos'),
            enabled: fc.boolean(),
            key: fc.constantFrom(...KEYS),
            required: fc.constantFrom(undefined, true),
            schema: fc.constantFrom(undefined, '{"type":"string"}'),
            value: fc.constantFrom(...VALUES),
        })
        // A pair with a value has its `=`: no row says it is bare and holds one.
        .map((row) => (row.value === '' ? row : { ...row, bare: undefined })),
    { maxLength: 7 },
);

/** Whether the bar has no way to show the row, said apart from the code it checks. */
function isUnseen(row: RequestLine): boolean {
    return !row.enabled || `${row.key}${row.value}` === '';
}

const EDIT_TEXTS = ['a', 'b', '=', '&', '?', 'x', '1', '%', ' ', '&&', 'a=1', '#', '{{', '}}'];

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

/** The line before its fragment, and the fragment: a `#` within a variable starts none. */
const FRAGMENT = /^((?:\{\{[^\s{}]+\}\}|[^#])*)(.*)$/s;

/** A `#` outside any variable: a row that holds one is shown spelled otherwise. */
function hasBareHash(text: string): boolean {
    return (FRAGMENT.exec(text)?.[2] ?? '') !== '';
}

/** What the bar did before it knew about rows: the whole query, again, from the text. */
function splitAnew(text: string): { query: RequestLine[]; url: string } {
    const [, line = '', fragment = ''] = FRAGMENT.exec(text) ?? [];
    const at = line.indexOf('?');

    if (at === -1) {
        return { query: [], url: text };
    }

    const query = line
        .slice(at + 1)
        .split('&')
        .filter((pair) => pair !== '')
        .map((pair) => {
            const equals = pair.indexOf('=');

            return {
                ...(equals === -1 ? { bare: true } : {}),
                enabled: true,
                key: equals === -1 ? pair : pair.slice(0, equals),
                value: equals === -1 ? '' : pair.slice(equals + 1),
            };
        });

    return { query, url: line.slice(0, at) + fragment };
}

/** A row the bar can spell and read back as it was: one the same key does not repeat, nor `=`, `&` or `#` break. */
function isEditable(rows: readonly RequestLine[], row: RequestLine): boolean {
    return (
        !isUnseen(row) &&
        !row.key.includes('=') &&
        !row.value.includes('&') &&
        !hasBareHash(row.value) &&
        rows.filter((each) => each.key === row.key).length === 1
    );
}

/** Names that begin like each other, so one of them is passed through on the way to another. */
const nearRowsArbitrary: fc.Arbitrary<RequestLine[]> = fc.uniqueArray(
    fc.record({
        description: fc.constantFrom(undefined, 'uno', 'dos'),
        enabled: fc.constantFrom(true, true, false),
        key: fc.constantFrom('p', 'page', 'page_size', 'limit'),
        schema: fc.constantFrom(undefined, '{"type":"string"}'),
        value: fc.constantFrom('', '1', '12'),
    }),
    { maxLength: 4, minLength: 1, selector: (row) => row.key },
);

/** A pair whose name begins like the ones of the rows, with a value or without one. */
const spellingArbitrary = fc
    .tuple(
        fc.constantFrom('p', 'page', 'page_size', 'pages', 'limit'),
        fc.constantFrom('', '=1', '=7'),
    )
    .map((parts) => parts.join(''));

/** The pairs with one more of them at a place, as much of it as is written; nothing written adds none. */
function withPair(pairs: readonly string[], at: number, written: string): string {
    const all = pairs.toSpliced(at, 0, ...(written === '' ? [] : [written]));

    return `${URL}?${all.join('&')}`;
}

/** The pair after each of its letters, from none of them to all. */
function lettersOf(spelling: string): string[] {
    return Array.from({ length: spelling.length + 1 }, (_, end) => spelling.slice(0, end));
}

/** The bar after each of the texts, every one written over the last. */
function typedOver(start: ReturnType<typeof splitUrlOf>, texts: readonly string[]) {
    return texts.reduce(({ memory, query }, text) => splitUrlOf(text, query, memory), start);
}

/** The pairs the bar shows, as it spells them. */
function pairsOf(rows: readonly RequestLine[]): string[] {
    return rows.filter((row) => !isUnseen(row)).map((row) => composeUrlOf('', [row]).slice(1));
}

describe('the rows the url bar leaves', () => {
    it('are the same rows, by reference and in the same order, when the line says what it said', async () => {
        await fc.assert(
            fc.property(urlArbitrary, rowsArbitrary, (base, rows) => {
                const { query, url } = splitUrlOf(composeUrlOf(base, rows), rows);

                expect(url).toBe(base);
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
            fc.property(urlArbitrary, rowsArbitrary, editsArbitrary, (base, rows, edits) => {
                const text = edited(composeUrlOf(base, rows), edits);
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
                    (row) =>
                        !row.key.includes('=') &&
                        !row.value.includes('&') &&
                        !hasBareHash(row.value),
                );
                const erased = splitUrlOf(URL, rows);
                const back = splitUrlOf(composeUrlOf(URL, rows), erased.query, erased.memory);

                expect(back.query.filter((row) => !isUnseen(row))).toEqual(
                    rows.filter((row) => !isUnseen(row)),
                );
                expect(back.query.filter(isUnseen)).toEqual(rows.filter(isUnseen));
                expect(back.memory.gone).toEqual([]);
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
                        each === row ? { ...row, bare: undefined, value: `${row.value}z` } : each,
                    );
                });
            }),
            FUZZ,
        );
    });
});

describe('a pair of the bar written letter by letter', () => {
    /** Halfway the pair may say the same as another one, and then nobody can tell which is which. */
    function isTwin(pairs: readonly string[], spelling: string): boolean {
        return lettersOf(spelling).some((each) => pairs.includes(each));
    }

    it('ends in the rows it would leave pasted whole, with the ones that went among them', async () => {
        await fc.assert(
            fc.property(
                nearRowsArbitrary,
                fc.nat(),
                fc.nat(),
                spellingArbitrary,
                (rows, pick, place, spelling) => {
                    const pairs = pairsOf(rows);
                    const left = pairs.toSpliced(pick % Math.max(pairs.length, 1), 1);
                    const at = place % (left.length + 1);

                    fc.pre(!isTwin(left, spelling));

                    const erased = splitUrlOf(withPair(left, 0, ''), rows);
                    const pasted = typedOver(erased, [withPair(left, at, spelling)]);
                    const typed = typedOver(
                        erased,
                        lettersOf(spelling).map((each) => withPair(left, at, each)),
                    );

                    expect(typed.query).toEqual(pasted.query);
                    expect(typed.memory.gone).toEqual(pasted.memory.gone);
                },
            ),
            FUZZ,
        );
    });

    it('is the row it was when it is erased letter by letter and pasted back', async () => {
        await fc.assert(
            fc.property(nearRowsArbitrary, fc.nat(), (rows, pick) => {
                const pairs = pairsOf(rows);

                fc.pre(pairs.length > 0);

                const at = pick % pairs.length;
                const spelling = pairs[at] ?? '';
                const left = pairs.toSpliced(at, 1);

                fc.pre(!isTwin(left, spelling));

                const start = splitUrlOf(composeUrlOf(URL, rows), rows);
                const back = typedOver(start, [
                    ...lettersOf(spelling)
                        .reverse()
                        .map((each) => withPair(left, at, each)),
                    withPair(left, at, spelling),
                ]);

                expect(back.query.filter((row) => !isUnseen(row))).toEqual(
                    rows.filter((row) => !isUnseen(row)),
                );
            }),
            FUZZ,
        );
    });
});
