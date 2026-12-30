import type { PinArea, Pins } from '@mandor/ipc';
import { createStore } from 'zustand/vanilla';

import { scopeToOrigin } from '../origin/origin-scope.js';

/** One pin or unpin of a thing of a workspace. */
export type PinChange = { workspaceId: string; area: PinArea; key: string; pinned: boolean };

type PinsState = {
    workspaceId: string | null;
    read: Pins;
    /** What is on its way to disk. */
    pending: readonly PinChange[];
    /** `read` with `pending` done on it: what the trees draw. */
    drawn: Pins;
};

export const NO_PINS: Pins = { collections: [], docs: [], models: [] };

/** What the person pinned in the open workspace. */
export const pinsStore = scopeToOrigin(
    createStore<PinsState>()(() => ({
        workspaceId: null,
        read: NO_PINS,
        pending: [],
        drawn: NO_PINS,
    })),
);

export function pinsWith(pins: Pins, { area, key, pinned }: PinChange): Pins {
    const others = pins[area].filter((each) => each !== key);

    return { ...pins, [area]: pinned ? [...others, key] : others };
}

/** Writes what is known and draws again, keeping the list of an area nothing touched. */
export function setPins(next: Partial<Omit<PinsState, 'drawn'>>): void {
    const { workspaceId, read, pending } = { ...pinsStore.getState(), ...next };
    const due = pending.filter((change) => change.workspaceId === workspaceId);

    pinsStore.setState({ ...next, drawn: due.reduce(pinsWith, read) });
}
