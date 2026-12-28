import { mkdir } from 'node:fs/promises';

import { atomicWrite } from '../disk/atomic-write.js';
import { docFile, docFileAt, docsDir } from './doc-path.js';

/**
 * Puts the whole text of the file at a path of the tree on disk, front matter included; its
 * folder is there already. The bytes land through the atomic write of the package, so a reader
 * arriving mid-write sees the old text or the new one, and a crash never leaves half a document.
 */
export async function replaceDocAt(
    root: string,
    workspaceId: string,
    path: string,
    text: string,
): Promise<void> {
    const file = docFileAt(root, workspaceId, path);

    await mkdir(docsDir(root, workspaceId), { recursive: true });
    await atomicWrite(file, text);
}

/**
 * The same for a doc told by its name, wherever it sits; a new one lands at the top. The name is
 * checked before the folder is made: one the domain refuses leaves the workspace exactly as it was.
 */
export async function replaceDoc(
    root: string,
    workspaceId: string,
    name: string,
    text: string,
): Promise<void> {
    const file = docFile(root, workspaceId, name);

    await mkdir(docsDir(root, workspaceId), { recursive: true });
    await atomicWrite(file, text);
}
