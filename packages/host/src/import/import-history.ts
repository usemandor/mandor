import type { Logger } from '../log/create-logger.js';
import { commitLeftovers, oweCommit, type OwedCommit } from '../repo/leftovers.js';

export type ImportHistory = {
    /** Owes the history the commit of what a document wrote. Called in the turn of the repo. */
    owe: (root: string, owed: OwedCommit) => void;
    /** Commits nothing more: what is still owed is found at the next opening. */
    close: () => void;
};

/** The commits of the documents that land, made behind them, each in a turn of its own. */
export function createImportHistory(logger: Logger): ImportHistory {
    const behind = new Map<string, Promise<void>>();
    let closed = false;

    return {
        owe: (root, owed) => {
            oweCommit(root, owed);

            const next = (behind.get(root) ?? Promise.resolve())
                .then(() => commitLeftovers(root, () => closed))
                .catch((error: unknown) => {
                    logger.log('warn', `an imported document was not committed: ${String(error)}`);
                });

            behind.set(root, next);
        },
        close: () => {
            closed = true;
        },
    };
}
