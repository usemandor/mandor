import { status } from '@mandor/git';
import { contentHashOf, isWriteTemporary, readTextOrNull } from '@mandor/store-fs';
import { join } from 'node:path';

/** A file the history does not hold as it is, and the mark of what it says; null once gone. */
export type PendingFiles = Map<string, string | null>;

function isUnder(file: string, place: string): boolean {
    return file === place || file.startsWith(`${place}/`);
}

async function markOf(root: string, file: string): Promise<string | null> {
    const text = await readTextOrNull(join(root, file));

    return text === null ? null : contentHashOf(text);
}

/** What the tree holds under `places`, spelled from the root of the repo, and no commit does. */
export async function pendingFiles(root: string, places: readonly string[]): Promise<PendingFiles> {
    const { staged, unstaged, untracked } = await status(root);
    const files = [...new Set([...staged, ...unstaged, ...untracked])].filter(
        (file) => !isWriteTemporary(file) && places.some((place) => isUnder(file, place)),
    );
    const marked = files.map(async (file) => [file, await markOf(root, file)] as const);

    return new Map(await Promise.all(marked));
}
