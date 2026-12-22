import { describe, expect, it } from 'vitest';

import { matchedRequestLines } from '../../src/request/matched-request-lines.js';
import type { RequestLine } from '../../src/request/request-line.js';

type Row = RequestLine & { tag: string };

function row(tag: string, key: string, value = '', extra: Partial<Row> = {}): Row {
    return { enabled: true, key, tag, value, ...extra };
}

describe('the rows a written list of pairs is', () => {
    it('gives every pair the row it already was, by reference, when nothing changed', () => {
        const rows = [row('0', 'a', '1'), row('1', 'a', '2'), row('2', 'b')];
        const { gone, lines } = matchedRequestLines(
            rows.map(({ key, value }) => ({ key, value })),
            rows,
        );

        expect(lines).toHaveLength(3);
        expect(lines[0]).toBe(rows[0]);
        expect(lines[1]).toBe(rows[1]);
        expect(lines[2]).toBe(rows[2]);
        expect(gone).toEqual([]);
    });

    it('keeps everything a row carried when the pair changes its value or its switch', () => {
        const carried = {
            description: 'por página',
            meta: { type: 'integer' as const },
            required: true,
            schema: '{"type":"integer"}',
        };
        const rows = [row('0', 'a', '1'), row('1', 'page', '1', carried), row('2', 'z', '3')];

        expect(
            matchedRequestLines(
                [
                    { key: 'a', value: '1' },
                    { key: 'page', value: '2' },
                    { key: 'z', value: '3' },
                ],
                rows,
            ).lines[1],
        ).toEqual({ ...rows[1], value: '2' });
        expect(
            matchedRequestLines(
                [
                    { key: 'a', value: '1' },
                    { enabled: false, key: 'page', value: '1' },
                    { key: 'z', value: '3' },
                ],
                rows,
            ).lines[1],
        ).toEqual({ ...rows[1], enabled: false });
    });

    it('lets the written description stand, leaves it when none is written and takes it away when empty', () => {
        const rows = [row('0', 'a', '1', { description: 'uno' })];

        expect(matchedRequestLines([{ key: 'a', value: '1' }], rows).lines[0]).toBe(rows[0]);
        expect(
            matchedRequestLines([{ description: 'dos', key: 'a', value: '1' }], rows).lines[0],
        ).toEqual({ ...rows[0], description: 'dos' });

        const cleared = matchedRequestLines([{ description: '', key: 'a', value: '1' }], rows);

        expect(cleared.lines[0]).toEqual({ enabled: true, key: 'a', tag: '0', value: '1' });
        expect(cleared.lines[0]).toEqual({ ...rows[0], description: undefined });
        expect(Object.values(cleared.lines[0] ?? {})).not.toContain('uno');
        expect(
            matchedRequestLines([{ description: '', key: 'a', value: '1' }], [row('0', 'a', '1')])
                .lines[0],
        ).toEqual({ enabled: true, key: 'a', tag: '0', value: '1' });
    });

    it('takes the row with the same pair before the row with the same key, wherever it stands', () => {
        const rows = [row('0', 'a', '1'), row('1', 'a', '2')];
        const { lines } = matchedRequestLines(
            [
                { key: 'a', value: '2' },
                { key: 'a', value: '1' },
            ],
            rows,
        );

        expect(lines[0]).toBe(rows[1]);
        expect(lines[1]).toBe(rows[0]);
    });

    it('takes a row of the same key when no row says the same pair', () => {
        const rows = [row('0', 'a', '1', { description: 'x' }), row('1', 'a', '2')];
        const { gone, lines } = matchedRequestLines(
            [
                { key: 'a', value: '3' },
                { key: 'a', value: '2' },
                { key: 'a', value: '4' },
            ],
            rows,
        );

        expect(lines[0]).toEqual({ ...rows[0], value: '3' });
        expect(lines[1]).toBe(rows[1]);
        expect(lines[2]).toEqual({ enabled: true, key: 'a', value: '4' });
        expect(gone).toEqual([]);
    });

    it('says a pair is a rename when as many pairs as rows are left over, in order', () => {
        const rows = [
            row('0', 'a', '1', { description: 'x' }),
            row('1', 'b', '2', { description: 'y' }),
        ];
        const { gone, lines } = matchedRequestLines(
            [
                { key: 'aa', value: '1' },
                { key: 'bb', value: '2' },
            ],
            rows,
        );

        expect(lines).toEqual([
            { ...rows[0], key: 'aa' },
            { ...rows[1], key: 'bb' },
        ]);
        expect(gone).toEqual([]);
    });

    /**
     * The document gave the schema and the mark to the old name, and no table shows them: on
     * another key they would say something nobody wrote, where nobody can see it.
     */
    it('leaves the contract behind on a rename, and keeps what the table shows', () => {
        const shown = {
            description: 'por página',
            enabled: false,
            meta: { type: 'integer' as const },
        };
        const page = row('0', 'page', '1', {
            ...shown,
            required: true,
            schema: '{"type":"integer"}',
        });
        const { gone, lines } = matchedRequestLines([{ key: 'size', value: '1' }], [page]);

        expect(lines).toEqual([row('0', 'size', '1', shown)]);
        expect(gone).toEqual([page]);

        const back = matchedRequestLines(
            [{ key: 'page', value: '1' }],
            [row('0', 'size', '1', shown)],
            gone,
        );

        expect(back.lines[0]).toBe(page);
    });

    it('offers no row again on a rename that left nothing behind', () => {
        const { gone } = matchedRequestLines([{ key: 'b', value: '1' }], [row('0', 'a', '1')]);

        expect(gone).toEqual([]);
    });

    it('makes new rows of the pairs no row answers for, enabled and with no description', () => {
        const { gone, lines } = matchedRequestLines(
            [
                { key: 'a', value: '1' },
                { description: 'nueva', enabled: false, key: 'b', value: '2' },
                { description: '', key: 'c', value: '3' },
            ],
            [],
        );

        expect(lines).toEqual([
            { enabled: true, key: 'a', value: '1' },
            { description: 'nueva', enabled: false, key: 'b', value: '2' },
            { enabled: true, key: 'c', value: '3' },
        ]);
        expect(gone).toEqual([]);
    });

    it('leaves out the rows no pair answers for, and offers them again', () => {
        const rows = [row('0', 'a'), row('1', 'b'), row('2', 'c')];
        const first = matchedRequestLines(
            [
                { key: 'a', value: '' },
                { key: 'c', value: '' },
            ],
            rows,
        );

        expect(first.lines).toEqual([rows[0], rows[2]]);
        expect(first.gone).toEqual([rows[1]]);

        const again = matchedRequestLines(
            [
                { key: 'a', value: '' },
                { key: 'b', value: '' },
                { key: 'c', value: '' },
            ],
            first.lines.filter((line): line is Row => 'tag' in line),
            first.gone,
        );

        expect(again.lines[1]).toBe(rows[1]);
        expect(again.gone).toEqual([]);
    });

    it('brings back the row that went with the same pair before one with the same key', () => {
        const gone = [
            row('0', 'a', '1', { description: 'uno' }),
            row('1', 'a', '2', { description: 'dos' }),
        ];
        const back = matchedRequestLines(
            [
                { key: 'a', value: '2' },
                { key: 'a', value: '9' },
            ],
            [],
            gone,
        );

        expect(back.lines[0]).toBe(gone[1]);
        expect(back.lines[1]).toEqual({ ...gone[0], value: '9' });
        expect(back.gone).toEqual([]);
    });

    it('says what is left over with the rows that stood first and the ones that already went after', () => {
        const rows = [row('0', 'a'), row('1', 'b')];
        const went = [row('2', 'c'), row('3', 'd')];
        const { gone } = matchedRequestLines([{ key: 'd', value: '' }], rows, went);

        expect(gone).toEqual([rows[0], rows[1], went[0]]);
    });

    it('does not take a row twice, nor a pair for another', () => {
        const rows = [row('0', 'a', '1')];
        const { lines } = matchedRequestLines(
            [
                { key: 'a', value: '1' },
                { key: 'a', value: '1' },
            ],
            rows,
        );

        expect(lines[0]).toBe(rows[0]);
        expect(lines[1]).toEqual({ enabled: true, key: 'a', value: '1' });
    });

    /** A row let go is never lost by the change that lets it go, however many go with it. */
    it('offers again every row the change let go, and only the newest of the ones gone before', () => {
        const rows = Array.from({ length: 6_000 }, (_, at) => row(String(at), `k${String(at)}`));
        const first = matchedRequestLines([], rows);

        expect(first.gone).toEqual(rows);

        const { gone } = matchedRequestLines([], [row('new', 'new')], first.gone);

        expect(gone).toHaveLength(5_001);
        expect(gone[0]?.tag).toBe('new');
        expect(gone.at(-1)).toBe(rows[4_999]);
    });
});

/** A row that counts how many times its key is read: what a search costs, said without a clock. */
class CountedRow implements RequestLine {
    static reads = 0;
    readonly enabled = true;
    readonly value: string;
    readonly #key: string;

    constructor(key: string, value: string) {
        this.#key = key;
        this.value = value;
    }

    get key(): string {
        CountedRow.reads += 1;

        return this.#key;
    }
}

/** How many times the keys are read when every one of the rows is written over with another key. */
function readsOf(size: number): number {
    const places = Array.from({ length: size }, (_, at) => String(at));
    const rows = places.map((at) => new CountedRow(`old${at}`, at));
    const went = places.map((at) => new CountedRow(`gone${at}`, at));

    CountedRow.reads = 0;
    matchedRequestLines(
        places.map((at) => ({ key: `new${at}`, value: 'x' })),
        rows,
        went,
    );

    return CountedRow.reads;
}

describe('the cost of finding which row each pair is', () => {
    it('grows with the rows, not with the rows times the pairs', () => {
        expect(readsOf(400)).toBeLessThan(readsOf(100) * 5);
    });
});
