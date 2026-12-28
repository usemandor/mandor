import { join } from 'node:path';

import { docEntries } from './doc-entries.js';
import { docsDir } from './doc-path.js';

async function namesBelow(dir: string): Promise<string[]> {
    const { docs, folders } = await docEntries(dir);
    const nested = await Promise.all(folders.map((folder) => namesBelow(join(dir, folder))));

    return [...docs, ...nested.flat()];
}

/**
 * The names of the docs of a workspace, wherever they sit, told by what its folders list: no
 * file is opened. Two files of one name are one doc.
 */
export async function docNames(root: string, workspaceId: string): Promise<string[]> {
    return [...new Set(await namesBelow(docsDir(root, workspaceId)))];
}
