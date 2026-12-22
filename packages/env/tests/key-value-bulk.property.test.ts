import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { bulkTextOf, linesOfBulk } from '../src/components/key-value/key-value-bulk-rows.js';
import type { KeyValueLine } from '../src/components/key-value/key-value-line.js';

/** Few characters, the ones a `key:value` text trips on, so the shapes it cannot say come often. */
const LETTERS = ['a', 'b', ':', '/', ' ', '1'];
const ONE_LINE = fc.string({ maxLength: 6, unit: fc.constantFrom(...LETTERS) });
const SPELLED = fc.string({ maxLength: 6, unit: fc.constantFrom(...LETTERS, '\n') });
const PLAIN = fc.string({ maxLength: 2, minLength: 1, unit: fc.constantFrom('a', 'b', '1') });

/** Rows whose key and value come from an arbitrary, some with a description and a contract. */
function rowOf(text: fc.Arbitrary<string>): fc.Arbitrary<Omit<KeyValueLine, 'id'>> {
    return fc.record(
        {
            description: fc.constantFrom('uno', 'dos'),
            disabled: fc.boolean(),
            name: text,
            required: fc.boolean(),
            schema: fc.constantFrom('{"type":"string"}', '{"type":"number"}'),
            value: text,
        },
        { requiredKeys: ['disabled', 'name', 'value'] },
    );
}

/** The rows around one, which may hold anything, and the one that is written in. */
function tableAround(text: fc.Arbitrary<string>) {
    const others = fc.array(rowOf(SPELLED), { maxLength: 3 });

    return fc.tuple(others, rowOf(text), others).map(([before, row, after]) => ({
        at: before.length,
        rows: [...before, row, ...after].map((each, at): KeyValueLine => ({
            ...each,
            id: String(at),
        })),
    }));
}

/** The text of the rows with the one at a place said some other way, or left out. */
function textWith(rows: readonly KeyValueLine[], at: number, written: string | null): string {
    return rows
        .map((row, place) => (place === at ? written : bulkTextOf([row])))
        .filter((each) => each !== null)
        .join('\n');
}

/** What a row carries besides its pair; its contract belongs to its key, so only under that key. */
function carriedUnder(key: string | undefined, row: KeyValueLine | undefined) {
    const { description, id, name, required, schema } = row ?? {};

    return { description, id, ...(name === key ? { required, schema } : {}) };
}

/** What a line says and carries, apart from the identity the table gives it. */
function withoutId(line: KeyValueLine): KeyValueLine {
    return { ...line, id: '' };
}

const FUZZ = { numRuns: 5_000, seed: 20_261_222 };

describe('the rows the bulk text says', () => {
    it('are the same rows, by reference, whatever they hold, when the text says what it said', async () => {
        await fc.assert(
            fc.property(tableAround(SPELLED), ({ rows }) => {
                const { lines, memory } = linesOfBulk(bulkTextOf(rows), rows);

                expect(memory.gone).toEqual([]);
                expect(lines).toHaveLength(rows.length);
                rows.forEach((row, at) => {
                    expect(lines[at]).toBe(row);
                });
            }),
            FUZZ,
        );
    });

    it('leave every row around the line written in untouched, by reference, whatever is written', async () => {
        await fc.assert(
            fc.property(tableAround(ONE_LINE), ONE_LINE, ({ at, rows }, written) => {
                const { lines } = linesOfBulk(textWith(rows, at, written), rows);
                const stays = written.trim() === '' ? 0 : 1;

                expect(lines).toHaveLength(rows.length - 1 + stays);
                expect(lines.slice(0, at).every((line, place) => line === rows[place])).toBe(true);
                expect(
                    lines.slice(at + stays).every((line, place) => line === rows[at + 1 + place]),
                ).toBe(true);
            }),
            FUZZ,
        );
    });

    it('keep the row written in as the one it was, without its contract once its key is another', async () => {
        await fc.assert(
            fc.property(tableAround(ONE_LINE), ONE_LINE, ({ at, rows }, written) => {
                fc.pre(written.trim() !== '');

                const line = linesOfBulk(textWith(rows, at, written), rows).lines[at];
                const key = line?.name;

                expect(key).toBeDefined();
                expect(carriedUnder(key, line)).toEqual(carriedUnder(key, rows[at]));
            }),
            FUZZ,
        );
    });

    it('are the same rows again when a line is erased and written back', async () => {
        await fc.assert(
            fc.property(tableAround(PLAIN), ({ at, rows }) => {
                const erased = linesOfBulk(textWith(rows, at, null), rows);
                const back = linesOfBulk(bulkTextOf(rows), erased.lines, erased.memory);

                expect(erased.lines).toHaveLength(rows.length - 1);
                expect(back.lines).toEqual(rows);
                expect(back.memory.gone).toEqual([]);
            }),
            FUZZ,
        );
    });

    it('are, for a line written letter by letter, the ones it would leave pasted whole', async () => {
        const names = fc.constantFrom('p', 'page', 'page_size', 'pages', 'limit');
        const near = fc.uniqueArray(rowOf(names), { maxLength: 4, selector: (row) => row.name });

        await fc.assert(
            fc.property(near, fc.nat(), names, fc.constantFrom('', ':', ':1'), (all, ...pick) => {
                const [place, name, value] = pick;
                const rows = all.map((row, id): KeyValueLine => ({ ...row, id: String(id) }));
                const [, ...left] = rows.map((row) => bulkTextOf([row]));
                const at = place % (left.length + 1);
                const letters = Array.from(`${name}${value}`, (_, end) =>
                    `${name}${value}`.slice(0, end + 1),
                );
                const textOf = (written: string): string =>
                    left.toSpliced(at, 0, written).join('\n');

                fc.pre(!letters.some((each) => left.includes(`${each}:`) || left.includes(each)));

                const erased = linesOfBulk(left.join('\n'), rows);
                const pasted = linesOfBulk(textOf(`${name}${value}`), erased.lines, erased.memory);
                const typed = letters.reduce(
                    ({ lines, memory }, each) => linesOfBulk(textOf(each), lines, memory),
                    erased,
                );

                expect(typed.lines.map(withoutId)).toEqual(pasted.lines.map(withoutId));
                expect(typed.memory.gone).toEqual(pasted.memory.gone);
            }),
            FUZZ,
        );
    });
});
