import type { ChangedEntity } from '@mandor/schema';
import { type RepoWatcher, watchRepo } from '@mandor/store-fs';

import type { Logger } from '../log/create-logger.js';
import { missedChangesOf } from '../repo/missed-changes.js';
import { followOutsideChanges } from '../repo/outside-changes.js';
import type { SecretsHome } from '../repo/outside-secrets.js';

/** The repo a watcher follows, and the commit it opens on, which whoever opens it reads. */
export type WatchedRepo = {
    root: string;
    home: SecretsHome;
    openedOn: Promise<string | null>;
};

export type OriginWatcher = Pick<RepoWatcher, 'dispose'> & {
    /**
     * Runs a write of thousands of files with nobody watching, since watched each one costs ten
     * times more on Windows, and looks at the repo again for what somebody else wrote meanwhile.
     */
    quietly: <T>(work: () => Promise<T>) => Promise<T>;
};

/**
 * The watcher of the files of the origin: what somebody else wrote goes to the history and
 * `push` tells the window, batch by batch, or with a look at the whole repo when events were
 * lost. A system that refuses it does not keep the origin shut: what changes outside is then
 * read the next time the window asks for it.
 */
export function watchOrigin(
    { root, home, openedOn }: WatchedRepo,
    logger: Logger,
    push: (entities: ChangedEntity[]) => void,
): OriginWatcher {
    const lookAgain = missedChangesOf(root, push, home, openedOn);
    const look = (): void => {
        void lookAgain().catch((error: unknown) => {
            logger.log('warn', `the repo could not be looked at again: ${String(error)}`);
        });
    };

    const follow = (): RepoWatcher => {
        const watcher = watchRepo(
            root,
            (changes) => {
                // A batch that could not be followed leaves the window on what it had: worth a
                // line in the log, not a fault of the process.
                void followOutsideChanges(root, changes, push, home).catch((error: unknown) => {
                    logger.log(
                        'warn',
                        `an edit made outside the app was not followed: ${String(error)}`,
                    );
                });
            },
            undefined,
            (error) => {
                logger.log(
                    'warn',
                    `changes made outside the app will not be seen: ${String(error)}`,
                );
            },
        );

        watcher.onLost(look);

        return watcher;
    };

    let current = follow();
    let left = false;

    return {
        dispose: () => {
            left = true;
            current.dispose();
        },
        quietly: async (work) => {
            current.dispose();

            try {
                return await work();
            } finally {
                if (!left) {
                    current = follow();
                    look();
                }
            }
        },
    };
}
