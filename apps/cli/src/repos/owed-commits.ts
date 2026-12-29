import { commitMessage, commitPaths } from '@mandor/git';
import { batchRuns, type OwedWrite, readOwedWrites, saveOwedWrites } from '@mandor/store-fs';

import { pendingFiles } from './pending-files.js';
import { refusalOf } from './refusal-of.js';

/**
 * One write of a batch joined to those it already owes: each file as the last write left it. The
 * words of the first stay while no other file comes in; then they count the files.
 */
function joined(owed: readonly OwedWrite[], next: OwedWrite): OwedWrite[] {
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

    const owed = await readOwedWrites(root);
    const next = { message, files };

    await saveOwedWrites(
        root,
        batch === undefined ? [...owed, next] : joined(owed, { ...next, batch }),
    );

    return true;
}

/**
 * The files of an owed write that are still as it left them: one changed since is whoever
 * changed it.
 */
async function stillOwed(root: string, { files }: OwedWrite): Promise<OwedWrite['files']> {
    const now = await pendingFiles(
        root,
        files.map((file) => file.path),
    );

    return files.filter((file) => now.get(file.path) === file.mark);
}

/** Why git refused an owed write; nothing once it is saved, or has nothing left to save. */
async function settle(root: string, owed: OwedWrite): Promise<string | undefined> {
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
 * were made. What a batch that still runs wrote is its own to save; what git still refuses waits
 * for the next one, and the first reason is returned. Runs in the turn of the repo.
 */
export async function commitOwedWrites(root: string): Promise<string | undefined> {
    const owed = await readOwedWrites(root);
    const left: OwedWrite[] = [];
    let refusal: string | undefined;

    for (const each of owed) {
        const running = each.batch !== undefined && (await batchRuns(root, each.batch));
        const refused = running ? undefined : await settle(root, each);

        if (running || refused !== undefined) {
            left.push(each);
            refusal ??= refused;
        }
    }

    if (owed.length > 0) {
        await saveOwedWrites(root, left);
    }

    return refusal;
}
