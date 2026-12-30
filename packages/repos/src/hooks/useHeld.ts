import type { Result } from '@mandor/ipc';
import { fireAndForget } from '@mandor/shell';
import { useEffect, useEffectEvent } from 'react';
import { useStore } from 'zustand';

import {
    changesPageStore,
    type Held,
    type HeldReadings,
    type PageReadings,
} from '../lib/changes-page-store.js';
import { letGoIfSlow } from '../lib/let-go-if-slow.js';

/** What is asked for: a reading of an origin, told from the others by its key. */
type Asked<T> = {
    of: string;
    /** Null asks for nothing. */
    key: string | null;
    ask: () => Promise<Result<T>>;
};

function heldIn<Slot extends keyof PageReadings>(
    held: HeldReadings,
    slot: Slot,
): Held<PageReadings[Slot]> | null {
    return held[slot];
}

/**
 * One answer of main, the only one its place in the page holds. The last one of the same origin
 * stays until the next is in, unless that takes long, and also while the page is out of sight, so
 * nothing goes blank between two of them. Undefined until the first, null when it could not be read.
 */
export function useHeld<Slot extends 'change' | 'diff'>(
    slot: Slot,
    { of, key, ask }: Asked<PageReadings[Slot]>,
): PageReadings[Slot] | null | undefined {
    const held = useStore(changesPageStore, (state) => heldIn(state, slot));
    const read = useEffectEvent(ask);

    useEffect(() => {
        if (key === null) {
            return undefined;
        }

        let alive = true;
        const inTime = letGoIfSlow(slot, key);

        fireAndForget(
            read().then((result) => {
                inTime();

                if (alive) {
                    const value = result.ok ? result.value : null;

                    changesPageStore.getState().hold(slot, { of, key, value });
                }
            }),
        );

        return () => {
            alive = false;
            inTime();
        };
    }, [slot, of, key]);

    return held?.of === of ? held.value : undefined;
}
