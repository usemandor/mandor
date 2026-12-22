import { describe, expect, it } from 'vitest';

import type { RequestLine } from '../../src/request/request-line.js';
import { typedRequestLines, type TextMemory } from '../../src/request/typed-request-lines.js';

const PAGE: RequestLine = {
    description: 'Página',
    enabled: true,
    key: 'page',
    meta: { type: 'integer' },
    required: true,
    schema: '{"type":"integer"}',
    value: '1',
};

function pair(spelling: string): { key: string; value: string } {
    const [key = '', value = ''] = spelling.split('=');

    return { key, value };
}

function row(spelling: string, extra: Partial<RequestLine> = {}): RequestLine {
    return { enabled: true, ...pair(spelling), ...extra };
}

type State = { memory: TextMemory; rows: readonly RequestLine[] };

/** The rows after writing the pair of one place in several steps, each one after the last. */
function written(steps: readonly string[], start: State): State {
    return steps.reduce<State>(({ memory, rows }, step) => {
        const pairs = step === '' ? [] : step.split('&').map(pair);
        const result = typedRequestLines(pairs, rows, memory);

        return { memory: result.memory, rows: result.lines };
    }, start);
}

function rowsOf(...rows: readonly RequestLine[]): State {
    return { memory: { gone: [] }, rows };
}

describe('a pair written letter by letter', () => {
    it('is the row it was when it is erased letter by letter and written back at once', () => {
        const erased = written(['page=', 'pag', 'p', ''], rowsOf(PAGE));

        expect(erased.rows).toEqual([]);
        expect(written(['page=1'], erased).rows[0]).toBe(PAGE);
    });

    it('is the row it was when its name is written over and then put back', () => {
        const { memory, rows } = written(['pag=1', 'pages=1', 'page=1'], rowsOf(PAGE));

        expect(rows[0]).toBe(PAGE);
        expect(memory.gone).toEqual([]);
    });

    it('takes nothing from a row that went when its name only passes through the one of that row', () => {
        const erased = written([''], rowsOf(PAGE));
        const { memory, rows } = written(['p', 'page', 'page_', 'page_size=10'], erased);

        expect(rows).toEqual([row('page_size=10')]);
        expect(memory.gone).toEqual([PAGE]);
    });

    it('brings back a row that went when it stops at its name', () => {
        const erased = written([''], rowsOf(PAGE));
        const { rows } = written(['p', 'page', 'page=7'], erased);

        expect(rows).toEqual([{ ...PAGE, value: '7' }]);
    });

    it('keeps the words of the row, and not its contract, when it ends with another name', () => {
        const { memory, rows } = written(['pag=1', 'p=1', 'per_page=1'], rowsOf(PAGE));

        expect(rows).toEqual([
            row('per_page=1', { description: 'Página', meta: { type: 'integer' } }),
        ]);
        expect(memory.gone).toEqual([PAGE]);
    });

    it('gives back every row it was written over, when they are pasted again', () => {
        const limit = row('limit=5', { description: 'Tope' });
        const over = written(['x', 'xy'], rowsOf(PAGE, limit));

        expect(over.rows).toEqual([row('xy')]);
        expect(written(['page=1&limit=5'], over).rows).toEqual([PAGE, limit]);
    });
});

describe('a pair somebody stopped writing', () => {
    it('starts anew when another hand changed its row, with what that hand left in it', () => {
        const { memory } = written(['pag=1'], rowsOf(PAGE));
        const described = row('pag=1', { description: 'Otra' });
        const { rows } = written(['page_size=1'], { memory, rows: [described] });

        expect(rows).toEqual([row('page_size=1', { description: 'Otra' })]);
    });

    it('is told from the row that stands by whoever writes, when its rows are made again', () => {
        const { memory } = written(['pag=1'], rowsOf(PAGE));
        const again = [row('pag=1', { description: 'Página' })];
        const read = [pair('page=1')];

        expect(typedRequestLines(read, again, memory).lines[0]).toBe(PAGE);
        expect(typedRequestLines(read, again, memory, () => false).lines[0]).toBe(PAGE);
        expect(typedRequestLines([pair('p=1')], again, memory, () => true).memory.gone).toEqual([
            PAGE,
        ]);
    });

    it('is left as it is by a change that touches no pair', () => {
        const typed = written(['pag=1'], rowsOf(PAGE));
        const nothing = typedRequestLines([], [], typed.memory);

        expect(nothing).toEqual({ lines: [], memory: typed.memory, places: [] });
        expect(nothing.memory).toBe(typed.memory);
    });

    it('keeps what it carried when it is renamed, taken out and written elsewhere', () => {
        const plain = row('page=1', { description: 'Página' });
        const moved = written(['limit=1', '', 'limit=1'], rowsOf(plain));

        expect(moved.rows).toEqual([row('limit=1', { description: 'Página' })]);
    });

    it('is read as the row it was when the pairs around it change with it', () => {
        const other = row('b=2', { description: 'dos' });
        const { memory, rows } = written(['p=1'], rowsOf(PAGE));
        const all = written(['page=1&b=3'], { memory, rows: [...rows, other] });

        expect(all.rows).toEqual([PAGE, { ...other, value: '3' }]);
    });
});

describe('the place of the rows a text writes', () => {
    it('is the one each row had, and nothing for one brought back or new', () => {
        const rows = [row('a=1'), row('b=2')];
        const read = ['b=2', 'a=1', 'c=3'].map(pair);

        expect(typedRequestLines(read, rows).places).toEqual([1, 0, undefined]);
        expect(typedRequestLines([pair('a=1')], [], { gone: rows }).places).toEqual([undefined]);
    });

    it('is the one of the pair being written, whichever row it turns out to be', () => {
        const start = written([''], rowsOf(PAGE));
        const { memory, rows } = written(['p'], start);

        expect(typedRequestLines([pair('page=1')], rows, memory).places).toEqual([0]);
    });

    it('is the one of the row that stands now, when the pair was written over several', () => {
        const over = written(['x'], rowsOf(PAGE, row('limit=5')));
        const read = ['page=1', 'limit=5', 'z=9'].map(pair);
        const rows = [...over.rows, row('z=1')];

        expect(typedRequestLines(read, rows, over.memory).places).toEqual([0, 0, 1]);
    });
});
