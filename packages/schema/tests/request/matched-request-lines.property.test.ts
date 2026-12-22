import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { matchedRequestLines } from '../../src/request/matched-request-lines.js';
import type { RequestLine } from '../../src/request/request-line.js';

/** A row as the request keeps it, with a `tag` no two rows share and what a table never shows. */
type Row = RequestLine & { tag: number };

/** A fixed seed, so a property does not turn red without a change in the code. */
const FUZZ = { numRuns: 2_000, seed: 20_261_217 };

const KEYS = ['a', 'b', 'c', 'page', '', 'a[b]'];
const VALUES = ['', '1', '2', 'x&y', '{{v}}', ' '];

const pairArbitrary = fc.record({
    description: fc.constantFrom(undefined, 'uno', 'dos'),
    enabled: fc.boolean(),
    key: fc.constantFrom(...KEYS),
    meta: fc.constantFrom(undefined, { type: 'string' as const }),
    required: fc.constantFrom(undefined, true),
    schema: fc.constantFrom(undefined, '{"type":"string"}'),
    value: fc.constantFrom(...VALUES),
});

const rowsArbitrary: fc.Arbitrary<Row[]> = fc
    .array(pairArbitrary, { maxLength: 8 })
    .map((pairs) => pairs.map((pair, tag) => ({ ...pair, tag })));

const spelledArbitrary = fc.array(
    fc.record({
        description: fc.constantFrom(undefined, '', 'tres'),
        enabled: fc.constantFrom(undefined, true, false),
        key: fc.constantFrom(...KEYS, 'new'),
        value: fc.constantFrom(...VALUES),
    }),
    { maxLength: 8 },
);

function spelling(row: Row): { key: string; value: string } {
    return { key: row.key, value: row.value };
}

function tagOf(line: RequestLine): number | undefined {
    return 'tag' in line && typeof line.tag === 'number' ? line.tag : undefined;
}

function tagsOf(lines: readonly RequestLine[]): number[] {
    return lines.flatMap((line) => tagOf(line) ?? []).sort((a, b) => a - b);
}

function hasContract(row: Row): boolean {
    return row.schema !== undefined || row.required !== undefined;
}

/** Whether no other row says the same key and value, so the pair can only be that row. */
function isUnique(rows: readonly Row[], row: Row): boolean {
    return rows.filter((each) => each.key === row.key && each.value === row.value).length === 1;
}

describe('the rows a written list of pairs is', () => {
    it('takes every row once, and leaves none unaccounted for, whatever is written', async () => {
        await fc.assert(
            fc.property(rowsArbitrary, spelledArbitrary, rowsArbitrary, (known, spelled, went) => {
                const gone = went.map((row) => ({ ...row, tag: row.tag + known.length }));
                const result = matchedRequestLines(spelled, known, gone);

                expect(result.lines).toHaveLength(spelled.length);
                const standing = tagsOf(result.lines);
                const left = tagsOf(result.gone);
                const both = result.gone.filter((row) => standing.includes(row.tag));

                expect(new Set(standing).size).toBe(standing.length);
                expect(new Set(left).size).toBe(left.length);
                expect(tagsOf([...known, ...gone])).toEqual(
                    [...new Set([...standing, ...left])].sort((a, b) => a - b),
                );
                // A renamed row stands under its new name, and is offered with the contract it left.
                expect(both.every(hasContract)).toBe(true);
                expect(result.lines.map(({ key, value }) => ({ key, value }))).toEqual(
                    spelled.map(({ key, value }) => ({ key, value })),
                );
            }),
            FUZZ,
        );
    });

    it('gives back the same rows, by reference, when nothing changed', async () => {
        await fc.assert(
            fc.property(rowsArbitrary, (rows) => {
                const result = matchedRequestLines(rows.map(spelling), rows);

                expect(result.gone).toEqual([]);
                expect(result.lines).toHaveLength(rows.length);

                rows.forEach((row, at) => {
                    expect(result.lines[at]).toBe(row);
                });
            }),
            FUZZ,
        );
    });

    it('leaves the others as they were when one row is deleted, and brings it back whole when it is written again', async () => {
        await fc.assert(
            fc.property(
                rowsArbitrary.filter((rows) => rows.length > 0),
                fc.nat(),
                (rows, pick) => {
                    const at = pick % rows.length;
                    const deleted = rows[at];
                    const rest = rows.filter((_, place) => place !== at);
                    const after = matchedRequestLines(rest.map(spelling), rows);

                    expect(after.lines).toHaveLength(rest.length);
                    expect(after.gone).toHaveLength(1);
                    after.lines.forEach((line) => {
                        expect(rows).toContain(line);
                    });

                    if (deleted !== undefined && isUnique(rows, deleted)) {
                        expect(after.lines).toEqual(rest);
                        expect(after.gone).toEqual([deleted]);
                    }

                    const back = matchedRequestLines(
                        rows.map(spelling),
                        after.lines.filter((line): line is Row => tagOf(line) !== undefined),
                        after.gone,
                    );

                    expect(back.gone).toEqual([]);
                    expect(tagsOf(back.lines)).toEqual(tagsOf(rows));

                    if (deleted !== undefined && isUnique(rows, deleted)) {
                        expect(back.lines).toEqual(rows);
                    }
                },
            ),
            FUZZ,
        );
    });

    it('keeps the rest of a row, and touches no other, when its key, value or switch changes', async () => {
        const changes = fc.constantFrom(
            (row: Row) => ({ ...row, key: 'new', required: undefined, schema: undefined }),
            (row: Row) => ({ ...row, value: 'new' }),
            (row: Row) => ({ ...row, enabled: !row.enabled }),
        );

        await fc.assert(
            fc.property(rowsArbitrary, fc.nat(), changes, (rows, pick, change) => {
                const alone = rows.filter(
                    (row) => rows.filter((each) => each.key === row.key).length === 1,
                );
                const row = alone[pick % Math.max(alone.length, 1)];

                if (row === undefined) {
                    return;
                }

                const edited = change(row);
                const written = rows.map((each) => (each === row ? edited : each));
                const result = matchedRequestLines(
                    written.map((each) => ({
                        enabled: each.enabled,
                        key: each.key,
                        value: each.value,
                    })),
                    rows,
                );

                expect(result.gone).toEqual(
                    edited.key !== row.key && hasContract(row) ? [row] : [],
                );
                result.lines.forEach((line, at) => {
                    expect(line).toEqual(written[at]);
                });
                rows.forEach((each, at) => {
                    if (each !== row) {
                        expect(result.lines[at]).toBe(each);
                    }
                });
            }),
            FUZZ,
        );
    });
});
