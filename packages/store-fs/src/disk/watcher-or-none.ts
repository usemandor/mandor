import type { FSWatcher } from 'node:fs';

/** Told when a watch could not be had or was lost: changes made outside go unseen from then on. */
export type Blind = (error: unknown) => void;

/** The watcher, or none when the system refuses it. */
export function watcherOrNone(open: () => FSWatcher, onBlind: Blind): FSWatcher | null {
    try {
        return open();
    } catch (error) {
        onBlind(error);

        return null;
    }
}
