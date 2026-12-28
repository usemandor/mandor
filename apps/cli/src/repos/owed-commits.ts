import { commitMessage, commitPaths } from '@mandor/git';
import { atomicWrite, mandorDir } from '@mandor/store-fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';

import { pendingFiles } from './pending-files.js';
import { refusalOf } from './refusal-of.js';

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

type Owed = z.infer<typeof owedSchema>[number];

/** Kept where git never looks: one command of the CLI hands it to the next. */
function owedFile(root: string): string {
    return join(mandorDir(root), 'owed-commits.json');
}

/** What cannot be read is owed to nobody: the app saves what it finds pending when it opens. */
async function readOwed(root: string): Promise<Owed[]> {
    try {
        return owedSchema.parse(JSON.parse(await readFile(owedFile(root), 'utf8')));
    } catch {
        return [];
    }
}

async function saveOwed(root: string, owed: readonly Owed[]): Promise<void> {
    if (owed.length === 0) {
        await rm(owedFile(root), { force: true });

        return;
    }

    await mkdir(mandorDir(root), { recursive: true });
    await atomicWrite(owedFile(root), JSON.stringify(owed));
}

/**
 * One write of a batch joined to those it already owes: each file as the last write left it. The
 * words of the first stay while no other file comes in; then they count the files.
 */
function joined(owed: readonly Owed[], next: Owed): Owed[] {
    const held = owed.find((each) => each.batch === next.batch);

    if (held === undefined) {
        return [...owed, next];
    }

    const marks = new Map(
        [...held.files, ...next.files].map(({ path, mark }) => [path, mark] as const),
    );
    const files = [...marks].map(([path, mark]) => ({ path, mark }));
    const message =
        files.length === held.files.length
            ? held.message
            : commitMessage({ kind: 'batch-writes', count: files.length });

    return owed.map((each) => (each === held ? { ...next, message, files } : each));
}

/**
 * Notes a write that stays without a commit, with what its commit would have taken: what is
 * pending under its places now, each file with the mark of what it says. Answers whether there
 * was anything to owe.
 */
export async function oweWrite(
    root: string,
    message: string,
    places: readonly string[],
    batch?: string,
): Promise<boolean> {
    const files = [...(await pendingFiles(root, places))].map(([path, mark]) => ({ path, mark }));

    if (files.length === 0) {
        return false;
    }

    const owed = await readOwed(root);
    const next = { message, files };

    await saveOwed(root, batch === undefined ? [...owed, next] : joined(owed, { ...next, batch }));

    return true;
}

/**
 * The files of an owed write that are still as it left them: one changed since is whoever
 * changed it.
 */
async function stillOwed(root: string, { files }: Owed): Promise<Owed['files']> {
    const now = await pendingFiles(
        root,
        files.map((file) => file.path),
    );

    return files.filter((file) => now.get(file.path) === file.mark);
}

/** Why git refused an owed write; nothing once it is saved, or has nothing left to save. */
async function settle(root: string, owed: Owed): Promise<string | undefined> {
    try {
        const files = await stillOwed(root, owed);

        if (files.length > 0) {
            await commitPaths(
                root,
                files.map((file) => file.path),
                owed.message,
            );
        }

        return undefined;
    } catch (error) {
        return refusalOf(error);
    }
}

/**
 * Saves what earlier writes left without a commit, each under its own words and in the order they
 * were made. What git still refuses waits for the next one, and the first reason is returned.
 * Runs in the turn of the repo.
 */
export async function commitOwedWrites(root: string): Promise<string | undefined> {
    const owed = await readOwed(root);
    const left: Owed[] = [];
    let refusal: string | undefined;

    for (const each of owed) {
        const refused = await settle(root, each);

        if (refused !== undefined) {
            left.push(each);
            refusal ??= refused;
        }
    }

    if (owed.length > 0) {
        await saveOwed(root, left);
    }

    return refusal;
}
