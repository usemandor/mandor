import { mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect } from '@playwright/test';

/** A folder whose making is the turn: only one of those who try at once gets to make it. */
const TURN = join(tmpdir(), 'mandor-e2e-clipboard');

async function takeTurn(): Promise<boolean> {
    return mkdir(TURN).then(
        () => true,
        () => false,
    );
}

/**
 * Runs what writes to the clipboard and reads it back while no other file does. The system has one
 * clipboard, and files that run side by side would paste what another one had just copied.
 */
export async function holdingClipboard<T>(use: () => Promise<T>): Promise<T> {
    await expect.poll(takeTurn, { timeout: 60_000 }).toBe(true);

    try {
        return await use();
    } finally {
        await rm(TURN, { force: true, maxRetries: 10, recursive: true });
    }
}
