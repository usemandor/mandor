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

/**
 * The reads of a list that fills the screen, put there by `land`. One overtaken by a newer read
 * answers when the newer one does, so whoever waits to see its own write on screen waits until
 * it is there.
 */
export function createLandedRead(): <Answer>(
    workspaceId: string,
    read: () => Promise<Answer>,
    land: (answer: Answer) => void,
) => Promise<Answer> {
    const ask = createLatestWorkspaceRead();
    const newest = new Map<string, Promise<unknown>>();

    return <Answer>(
        workspaceId: string,
        read: () => Promise<Answer>,
        land: (answer: Answer) => void,
    ): Promise<Answer> => {
        const latest = ask(workspaceId);
        const landing: Promise<Answer> = read().then((answer) => {
            const newer = newest.get(workspaceId);

            if (newer !== landing) {
                return newer as Promise<Answer>;
            }

            if (latest()) {
                land(answer);
            }

            return answer;
        });

        newest.set(workspaceId, landing);

        return landing;
    };
}
