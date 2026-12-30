import { changesPageStore, type PageReadings } from './changes-page-store.js';

/** How long what was read before stands for what was asked for after it. */
const STAND_IN_MS = 300;

/**
 * Lets go of the last answer of a place when the one asked for takes long, so the person sees
 * that it is being read and not something else. The same answer read again stays, however long
 * it takes. Answers how to call it off.
 */
export function letGoIfSlow(slot: keyof PageReadings, key: string): () => void {
    const timer = setTimeout(() => {
        const held = changesPageStore.getState()[slot];

        if (held !== null && held.key !== key) {
            changesPageStore.getState().hold(slot, null);
        }
    }, STAND_IN_MS);

    return () => {
        clearTimeout(timer);
    };
}
