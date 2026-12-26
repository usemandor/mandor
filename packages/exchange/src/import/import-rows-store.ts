import type { ImportWay } from '@mandor/interop-core';
import type { ImportRow, ImportRowsChanged } from '@mandor/ipc';
import { bridge, fireAndForget } from '@mandor/shell';
import { createStore } from 'zustand/vanilla';

export type ImportRowsState = {
    /** The documents in the order main keeps them, whatever their state. */
    ids: readonly string[];
    byId: Readonly<Record<string, ImportRow>>;
    /** A document enters checked, so only the ones taken out are kept. */
    unchecked: ReadonlySet<string>;
    /** How each one that is already there comes in, when it is not the usual way. */
    ways: Readonly<Record<string, ImportWay>>;
};

type ImportRowsActions = {
    apply: (push: ImportRowsChanged) => void;
    /** Takes what main holds, except what it has told since it was asked. */
    seed: (rows: readonly ImportRow[], told: ReadonlySet<string>) => void;
    check: (ids: readonly string[], checked: boolean) => void;
    /** Takes them all in, or all out when every one of them is in already. */
    toggle: (ids: readonly string[]) => void;
    setWay: (id: string, way: ImportWay) => void;
};

/** The rows kept, in this order, with the choices made about them; the choices of the rest go. */
function keeping(
    { unchecked, ways }: ImportRowsState,
    ids: readonly string[],
    byId: ImportRowsState['byId'],
): ImportRowsState {
    return {
        ids,
        byId,
        unchecked: new Set([...unchecked].filter((id) => id in byId)),
        ways: Object.fromEntries(Object.entries(ways).filter(([id]) => id in byId)),
    };
}

function applied(state: ImportRowsState, { rows, gone }: ImportRowsChanged): ImportRowsState {
    const left = new Set(gone);
    const added = rows.filter(({ id }) => !(id in state.byId)).map(({ id }) => id);
    const changed = rows.map((row) => [row.id, row] as const);
    const byId = Object.fromEntries(
        [...Object.entries(state.byId), ...changed].filter(([id]) => !left.has(id)),
    );

    return keeping(
        state,
        [...state.ids, ...added].filter((id) => !left.has(id)),
        byId,
    );
}

/** The list of main, with what it told while the question was on its way laid over it. */
function seeded(
    state: ImportRowsState,
    rows: readonly ImportRow[],
    told: ReadonlySet<string>,
): ImportRowsState {
    const later = state.ids.filter((id) => told.has(id));
    const listed = rows.filter(({ id }) => !told.has(id));
    const byId = Object.fromEntries([
        ...listed.map((row) => [row.id, row] as const),
        ...later.flatMap((id) => {
            const row = state.byId[id];

            return row === undefined ? [] : [[id, row] as const];
        }),
    ]);
    const ids = new Set([...rows.map(({ id }) => id), ...later]);

    return keeping(
        state,
        [...ids].filter((id) => id in byId),
        byId,
    );
}

function withChecks(
    unchecked: ReadonlySet<string>,
    ids: readonly string[],
    checked: boolean,
): ReadonlySet<string> {
    const next = new Set(unchecked);

    for (const id of ids) {
        if (checked) {
            next.delete(id);
        } else {
            next.add(id);
        }
    }

    return next;
}

// store-scope: window — the documents belong to the window: each lands where its door was.
export const importRowsStore = createStore<ImportRowsActions & ImportRowsState>()((set) => ({
    ids: [],
    byId: {},
    unchecked: new Set<string>(),
    ways: {},
    apply: (push) => {
        set((state) => applied(state, push));
    },
    seed: (rows, told) => {
        set((state) => seeded(state, rows, told));
    },
    check: (ids, checked) => {
        set((state) => ({ unchecked: withChecks(state.unchecked, ids, checked) }));
    },
    toggle: (ids) => {
        set((state) => ({
            unchecked: withChecks(
                state.unchecked,
                ids,
                ids.some((id) => state.unchecked.has(id)),
            ),
        }));
    },
    setWay: (id, way) => {
        set((state) => ({ ways: { ...state.ways, [id]: way } }));
    },
}));

/** What main has told since each question about the whole list that is still on its way. */
const questions = new Set<Set<string>>();

/**
 * Takes the whole list from main. A change crosses a moment after it happens, so whoever has to
 * find something in the list right away asks for it instead of waiting to be told.
 */
export async function askImportRows(): Promise<void> {
    const told = new Set<string>();

    questions.add(told);

    const result = await bridge.import.rows();

    questions.delete(told);

    if (result.ok) {
        importRowsStore.getState().seed(result.value.rows, told);
    }
}

/** Listens to the changes and asks for the whole list; what answers it stops listening. */
function listen(): () => void {
    const unsubscribe = bridge.import.onRowsChanged((push) => {
        const ids = [...push.rows.map((row) => row.id), ...push.gone];

        for (const told of questions) {
            for (const id of ids) {
                told.add(id);
            }
        }

        importRowsStore.getState().apply(push);
    });

    fireAndForget(askImportRows());

    return unsubscribe;
}

/** The card and the dialog both listen, and a change must be taken in once. */
let listeners = 0;
let hangUp: (() => void) | null = null;

/**
 * Keeps the store as main has it, so a window loaded again finds what was going on. Every listener
 * shares one subscription; what answers it lets this one go.
 */
export function connectImportRows(): () => void {
    let gone = false;

    listeners += 1;
    hangUp ??= listen();

    return () => {
        if (gone) {
            return;
        }

        gone = true;
        listeners -= 1;

        if (listeners === 0) {
            hangUp?.();
            hangUp = null;
        }
    };
}
