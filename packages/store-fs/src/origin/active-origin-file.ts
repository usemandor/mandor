import { rm } from 'node:fs/promises';
import { join } from 'node:path';

import { slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { atomicWrite } from '../disk/atomic-write.js';
import { readTextOrNull } from '../disk/read-text.js';

/**
 * The origin the app was left in, so the next start opens there. It sits beside the list of
 * origins and apart from it: the list is also written by processes that work in an origin without
 * the person ever opening it.
 */
export const ACTIVE_ORIGIN_FILE = 'active-origin.json';

const activeOriginSchema = z.object({ id: slugSchema });

/**
 * The id the app was left in, or nothing before the first choice. A file that is there and does
 * not name one fails instead: whoever starts the app has to say it could not go back.
 */
export async function readActiveOrigin(userDataDir: string): Promise<string | null> {
    const source = await readTextOrNull(join(userDataDir, ACTIVE_ORIGIN_FILE));

    if (source === null) {
        return null;
    }

    return activeOriginSchema.parse(JSON.parse(source)).id;
}

export async function writeActiveOrigin(userDataDir: string, id: string): Promise<void> {
    await atomicWrite(join(userDataDir, ACTIVE_ORIGIN_FILE), JSON.stringify({ id }));
}

/** Forgets the choice when it names this origin; any other one stays as it is. */
export async function forgetActiveOrigin(userDataDir: string, id: string): Promise<void> {
    const kept = await readActiveOrigin(userDataDir).catch(() => null);

    if (kept !== id) {
        return;
    }

    await rm(join(userDataDir, ACTIVE_ORIGIN_FILE), { force: true });
}
