import type { DocLevel } from '@mandor/schema';

import { readTreeLevel, writeTreeLevel } from '../tree/tree-level.js';
import { docsSpace } from './docs-space.js';

/** What a level of the docs says of itself; nothing when its file is missing or unreadable. */
export function readDocLevel(root: string, workspaceId: string, folder: string): Promise<DocLevel> {
    return readTreeLevel(docsSpace(root, workspaceId), folder);
}

/** Writes the keys of `patch` into the file of a level, and leaves the rest of it as it was. */
export function writeDocLevel(
    root: string,
    workspaceId: string,
    folder: string,
    patch: Partial<DocLevel>,
): Promise<void> {
    return writeTreeLevel(docsSpace(root, workspaceId), folder, patch);
}
