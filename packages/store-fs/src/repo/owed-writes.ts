import { mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';

import { atomicWrite } from '../disk/atomic-write.js';
import { mandorDir } from './repo-path.js';

/**
 * A write not saved yet, because git refused it or because its batch has not ended: its words,
 * and each file as that write left it.
 */
const owedSchema = z.array(
    z.object({
        message: z.string(),
        files: z.array(z.object({ path: z.string(), mark: z.string().nullable() })),
        /** The batch that wrote it, whose writes are saved as one. */
        batch: z.string().optional(),
    }),
);

export type OwedWrite = z.infer<typeof owedSchema>[number];

/** Kept where git never looks: one process hands it to the next. */
function owedFile(root: string): string {
    return join(mandorDir(root), 'owed-commits.json');
}

/** What cannot be read is owed to nobody: the app saves what it finds pending when it opens. */
export async function readOwedWrites(root: string): Promise<OwedWrite[]> {
    try {
        return owedSchema.parse(JSON.parse(await readFile(owedFile(root), 'utf8')));
    } catch {
        return [];
    }
}

/** Asked in the turn of the repo, as what it replaces was read in it. */
export async function saveOwedWrites(root: string, owed: readonly OwedWrite[]): Promise<void> {
    if (owed.length === 0) {
        await rm(owedFile(root), { force: true });

        return;
    }

    await mkdir(mandorDir(root), { recursive: true });
    await atomicWrite(owedFile(root), JSON.stringify(owed));
}
