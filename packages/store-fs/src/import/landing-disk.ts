import { rm } from 'node:fs/promises';

import { renameWithRetry } from '../disk/rename-with-retry.js';

/**
 * A folder is refused for longer than a file: an antivirus walking it, or a watcher, holds it
 * while it reads what is inside. Twenty attempts wait a little under three seconds.
 */
const FOLDER_ATTEMPTS = 20;

/** Removing waits for a holder too: each retry waits 100 ms longer than the one before. */
export const HELD_REMOVAL = { recursive: true, maxRetries: 5 } as const;

/** What a landing does to the disk, handed in so a step of it can be made to fail. */
export type LandingDisk = {
    move: (from: string, to: string) => Promise<void>;
    forget: (file: string) => Promise<void>;
};

export const LANDING_DISK: LandingDisk = {
    move: (from, to) => renameWithRetry(from, to, FOLDER_ATTEMPTS),
    forget: (file) => rm(file, HELD_REMOVAL),
};
