import type { Logger } from '../log/create-logger.js';
import { commitLeftovers, oweCommit, type OwedCommit } from '../repo/leftovers.js';

export type ImportHistory = {
    /** Owes the history the commit of what a document wrote. Called in the turn of the repo. */
    owe: (root: string, owed: OwedCommit) => void;
    /** Hears whether documents are being written: what is owed is committed once none is. */
    writing: (isWriting: boolean) => void;
    /** Commits nothing more: what is still owed is found at the next opening. */
    close: () => void;
};

/**
 * The commits of the documents that land, each in a turn of its own. Git takes longer over a
 * document than the landing of the next one, which waits for the same turn: so they are made
 * once no document is left to write, and give way to those that come meanwhile.
 */
export function createImportHistory(logger: Logger): ImportHistory {
    /** The commits of each repo something landed in, one after another. */
    const behind = new Map<string, Promise<void>>();
    let isHeld = false;
    let isClosed = false;

    function settle(root: string, before: Promise<void>): Promise<void> {
        return before
            .then(() => commitLeftovers(root, () => isClosed || isHeld))
            .catch((error: unknown) => {
                logger.log('warn', `an imported document was not committed: ${String(error)}`);
            });
    }

    return {
        owe: (root, owed) => {
            oweCommit(root, owed);
            behind.set(root, behind.get(root) ?? Promise.resolve());
        },
        writing: (isWriting) => {
            isHeld = isWriting;

            for (const [root, before] of isWriting ? [] : behind) {
                behind.set(root, settle(root, before));
            }
        },
        close: () => {
            isClosed = true;
        },
    };
}
