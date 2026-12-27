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
): RepoWatcher {
    const lookAgain = missedChangesOf(root, push, home, openedOn);
    const watcher = watchRepo(
        root,
        (changes) => {
            // A batch that could not be followed leaves the window on what it had: worth a line
            // in the log, not a fault of the process.
            void followOutsideChanges(root, changes, push, home).catch((error: unknown) => {
                logger.log(
                    'warn',
                    `an edit made outside the app was not followed: ${String(error)}`,
                );
            });
        },
        undefined,
        (error) => {
            logger.log('warn', `changes made outside the app will not be seen: ${String(error)}`);
        },
    );

    watcher.onLost(() => {
        void lookAgain().catch((error: unknown) => {
            logger.log('warn', `the repo could not be looked at again: ${String(error)}`);
        });
    });

    return watcher;
}
