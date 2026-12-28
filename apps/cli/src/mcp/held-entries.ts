import { readdir } from 'node:fs/promises';

/** What the system leaves in a folder somebody opened: nothing anyone put there to keep. */
const SYSTEM_FILES: ReadonlySet<string> = new Set(['.DS_Store', 'Thumbs.db']);

/**
 * How many entries a directory holds besides `own`, the file that keeps its name and order. Disk
 * is asked, not the tree: the tree leaves out a file it cannot read, and taking the directory
 * away would take that file with it.
 */
export async function heldEntries(dir: string, own: string): Promise<number> {
    const names = await readdir(dir);

    return names.filter((name) => name !== own && !SYSTEM_FILES.has(name)).length;
}

export function things(count: number): string {
    return count === 1 ? '1 thing' : `${String(count)} things`;
}
