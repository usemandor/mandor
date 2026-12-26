import { shellStore } from '../shell-store.js';
import { createLatestRead } from './latest-read.js';
import { createLatestReadPerKey } from './latest-read-per-key.js';

/**
 * The turn of the reads that fill the screen with one workspace. With one open, only its own reads
 * answer, the one asked last: whoever reads another again after a write may do so once the window
 * has moved on, and that read neither draws there nor ends the turn of the read the screen waits
 * for. With none open yet, the workspace asked for last answers, whichever read answers last.
 */
export function createLatestWorkspaceRead(): (workspaceId: string) => () => boolean {
    const ofOne = createLatestReadPerKey();
    const ofAll = createLatestRead();

    return (workspaceId) => {
        const latestOfIt = ofOne(workspaceId);
        const latestOfAll = ofAll();

        return () => {
            const open = shellStore.getState().activeWorkspaceId;

            if (open === null) {
                return latestOfAll();
            }

            return open === workspaceId && latestOfIt();
        };
    };
}
