import type { ErrorCode } from '@mandor/ipc';

import type { AheadQueue } from './ahead-queue.js';
import type { AheadList } from './write-ahead.js';

/** One change to a row of a flat list, painted while main has not confirmed it. */
export type RowChange<Row> = {
    workspaceId: string;
    id: string;
    /** What stands under the id once the change is made: nothing, for a row that goes. */
    row: (held: Row | undefined) => Row | undefined;
    /** The row is born with it: what is asked of the row after stands on it. */
    born?: true;
    /** What the person typed for it, which a refusal gives back. */
    typed?: string | undefined;
};

/** A row already on the list, as the disk holds it, is not put there again. */
export function rowAdded<Row>(workspaceId: string, id: string, row: Row): RowChange<Row> {
    return { workspaceId, id, row: (held) => held ?? row, born: true };
}

export function rowPatched<Row>(
    workspaceId: string,
    id: string,
    patch: Partial<Row>,
    typed?: string,
): RowChange<Row> {
    return { workspaceId, id, row: (held) => held && { ...held, ...patch }, typed };
}

export function rowGone<Row>(workspaceId: string, id: string): RowChange<Row> {
    return { workspaceId, id, row: () => undefined };
}

/** How a list of rows tells them apart and puts them in order. */
export type RowShape<Row> = {
    idOf: (row: Row) => string;
    order: (one: Row, other: Row) => number;
};

/**
 * The list on screen: `rows` with what waits for main done on it, in its order. It is the very
 * same list when nothing waits for that workspace. Doing a change twice comes to the same.
 */
export function drawnRows<Row>(
    rows: readonly Row[],
    changes: readonly RowChange<Row>[],
    workspaceId: string | null,
    { idOf, order }: RowShape<Row>,
): Row[] {
    const due = changes.filter((change) => change.workspaceId === workspaceId);

    if (due.length === 0) {
        return rows as Row[];
    }

    const byId = new Map(rows.map((row) => [idOf(row), row]));

    for (const { id, row } of due) {
        const next = row(byId.get(id));

        if (next === undefined) {
            byId.delete(id);
        } else {
            byId.set(id, next);
        }
    }

    return [...byId.values()].toSorted(order);
}

/** What a store of rows gives to write them ahead. */
export type AheadRows<Row> = {
    queue: AheadQueue;
    pending: () => readonly RowChange<Row>[];
    /** Keeps what waits and paints the list again with it. */
    setPending: (pending: readonly RowChange<Row>[]) => void;
    refused: (code: ErrorCode, typed: string | undefined) => void;
    read: () => Promise<unknown>;
};

export function aheadRows<Row>({
    queue,
    pending,
    setPending,
    refused,
    read,
}: AheadRows<Row>): AheadList<RowChange<Row>> {
    return {
        queue,
        painted: pending,
        paint: (changes) => {
            setPending([...pending(), ...changes]);
        },
        drop: (changes) => {
            setPending(pending().filter((each) => !changes.includes(each)));
        },
        buildsOn: (later, earlier) =>
            earlier.born === true &&
            later.id === earlier.id &&
            later.workspaceId === earlier.workspaceId,
        refused: (code, taken) => {
            refused(code, taken.findLast(({ typed }) => typed !== undefined)?.typed);
        },
        read,
    };
}
