import { describe, expect, it } from 'vitest';

import { createAheadQueue } from '../../src/writes/ahead-queue.js';
import {
    aheadRows,
    drawnRows,
    rowAdded,
    rowGone,
    rowPatched,
    type RowChange,
} from '../../src/writes/row-changes.js';

type Row = { id: string; name: string };

const WS = 'uno';
const PEDIDOS = { id: 'p', name: 'Pedidos' };
const ENVIOS = { id: 'e', name: 'Envios' };

function draw(rows: readonly Row[], changes: readonly RowChange<Row>[], workspaceId = WS): Row[] {
    return drawnRows(rows, changes, workspaceId, {
        idOf: (row) => row.id,
        order: (one, other) => one.name.localeCompare(other.name),
    });
}

describe('the rows of a list with what waits for main done on them', () => {
    it('puts a new one in its place, and once when the disk already holds it', () => {
        const added = rowAdded(WS, 'c', { id: 'c', name: 'Cobros' });

        expect(draw([ENVIOS, PEDIDOS], [added]).map(({ name }) => name)).toEqual([
            'Cobros',
            'Envios',
            'Pedidos',
        ]);
        expect(draw([{ id: 'c', name: 'Cobros 2' }], [added])).toEqual([
            { id: 'c', name: 'Cobros 2' },
        ]);
    });

    it('changes one that is there, and does nothing about one that is not', () => {
        const patched = rowPatched<Row>(WS, 'p', { name: 'Altas' }, 'Altas');

        expect(draw([ENVIOS, PEDIDOS], [patched])).toEqual([{ id: 'p', name: 'Altas' }, ENVIOS]);
        expect(draw([ENVIOS], [patched])).toEqual([ENVIOS]);
    });

    it('takes one away', () => {
        expect(draw([ENVIOS, PEDIDOS], [rowGone<Row>(WS, 'e')])).toEqual([PEDIDOS]);
    });

    it('leaves the list it was given when nothing is of its workspace', () => {
        const rows = [PEDIDOS, ENVIOS];

        expect(draw(rows, [rowGone<Row>('dos', 'e')])).toBe(rows);
        expect(draw(rows, [])).toBe(rows);
    });
});

describe('aheadRows', () => {
    function held() {
        let pending: readonly RowChange<Row>[] = [];
        const said: (string | undefined)[] = [];
        const list = aheadRows<Row>({
            queue: createAheadQueue(),
            pending: () => pending,
            setPending: (next) => {
                pending = next;
            },
            refused: (_code, typed) => said.push(typed),
            read: () => Promise.resolve(),
        });

        return { list, said, pending: () => pending };
    }

    it('keeps what waits, and lets go of what it is told to', () => {
        const rows = held();
        const added = rowAdded(WS, 'c', { id: 'c', name: 'Cobros' });
        const gone = rowGone<Row>(WS, 'p');

        rows.list.paint([added, gone]);
        rows.list.drop([added]);

        expect(rows.pending()).toEqual([gone]);
        expect(rows.list.painted()).toEqual([gone]);
    });

    it('takes as built on a new row whatever is asked of it after, and nothing else', () => {
        const { list } = held();
        const added = rowAdded(WS, 'c', { id: 'c', name: 'Cobros' });

        expect(list.buildsOn(rowPatched<Row>(WS, 'c', { name: 'x' }), added)).toBe(true);
        expect(list.buildsOn(rowGone<Row>(WS, 'p'), added)).toBe(false);
        expect(list.buildsOn(rowGone<Row>('dos', 'c'), added)).toBe(false);
        expect(list.buildsOn(rowGone<Row>(WS, 'c'), rowPatched<Row>(WS, 'c', {}))).toBe(false);
    });

    it('says a refusal with the last thing the person typed in what was taken back', () => {
        const rows = held();

        rows.list.refused('fs-write', [
            rowAdded(WS, 'c', { id: 'c', name: 'New doc' }),
            rowPatched<Row>(WS, 'c', { name: 'Cobros' }, 'Cobros'),
        ]);
        rows.list.refused('fs-write', [rowGone<Row>(WS, 'p')]);

        expect(rows.said).toEqual(['Cobros', undefined]);
    });
});
