import { rm } from 'node:fs/promises';
import { join } from 'node:path';

import { parseRepo, SEGMENT } from '@mandor/schema';

import { forgetListedItems } from '../collection/listed-items.js';
import { entriesOrNone } from '../disk/directory-entries.js';
import { readOrThrow } from '../disk/read-or-throw.js';
import { writeDocument } from '../disk/write-document.js';
import { removePrivateFiles } from '../workspace/delete-workspace.js';
import { repoFile, workspacesDir, globalsFile } from './repo-path.js';

/**
 * Leaves the repo without workspaces and without globals: the directories go, with what `.mandor`
 * keeps of each, and the order they were listed in goes with them. The repo itself stays;
 * emptying is not removing.
 */
export async function emptyRepo(root: string): Promise<void> {
    const { document, value } = await readOrThrow(repoFile(root), parseRepo);
    const entries = await entriesOrNone(workspacesDir(root));
    const folders = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    // A folder made by hand under a name no id takes has nothing of its own in `.mandor`.
    const ids = new Set([...value.workspaces, ...folders.filter((name) => SEGMENT.test(name))]);

    await Promise.all(
        folders.map((name) =>
            rm(join(workspacesDir(root), name), { force: true, recursive: true }),
        ),
    );
    forgetListedItems();
    // The globals are of the origin: an origin that keeps them is not empty.
    await rm(globalsFile(root), { force: true });
    await Promise.all([...ids].map((id) => removePrivateFiles(root, id)));
    await writeDocument(repoFile(root), document, { workspaces: [] });
}
