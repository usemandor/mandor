import { rm } from 'node:fs/promises';

import { FOLDER_ATTEMPTS, renameWithRetry } from '../disk/rename-with-retry.js';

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
