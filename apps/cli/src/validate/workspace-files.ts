import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

/** The name an export gives a workspace file, whichever of the two spellings it was saved as. */
const WORKSPACE_FILE = /\.mandor\.(?:yaml|yml|json)$/iu;

/** Folders that hold what other tools put there, and no file of the person. */
const SKIPPED = new Set(['node_modules', '.git']);

type Read = { folders: string[]; files: string[] };

/** The folders to go into and the workspace files right in one folder, by their place. */
async function readPlace(folder: string, place: string): Promise<Read> {
    const entries = await readdir(join(folder, place), { withFileTypes: true });
    const placed = (name: string) => (place === '' ? name : `${place}/${name}`);

    return {
        folders: entries
            .filter((entry) => entry.isDirectory() && !SKIPPED.has(entry.name))
            .map(({ name }) => placed(name)),
        files: entries
            .filter((entry) => entry.isFile() && WORKSPACE_FILE.test(entry.name))
            .map(({ name }) => placed(name)),
    };
}

/** The workspace files under a folder, by their place in it, in order of name. */
export async function workspaceFilesIn(folder: string): Promise<string[]> {
    const found: string[] = [];
    const folders = [''];

    // The list grows while it is walked. What is skipped is never entered: it may hold more
    // files than all the rest of a project.
    for (const place of folders) {
        const read = await readPlace(folder, place);

        folders.push(...read.folders);
        found.push(...read.files);
    }

    return found.toSorted();
}
