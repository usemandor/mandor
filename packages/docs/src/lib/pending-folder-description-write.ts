import { bridge, createPendingWrites } from '@mandor/shell';

import { docsStore } from '../docs-store.js';
import { folderKey, keepFolderDescription } from './folder-description.js';
import { takeReadTurn } from './take-read-turn.js';

type DescriptionWrite = { workspaceId: string; path: string; description: string };

const PENDING = createPendingWrites<string, DescriptionWrite>(writeNow);

/** The groups whose words disk refused: the window keeps what it shows of them. */
const REFUSED = new Set<string>();

/**
 * Shows the words of a group at once and writes them a moment after the last key, as a doc does.
 * An empty text takes the key out of the file.
 */
export function scheduleFolderDescriptionWrite(
    workspaceId: string,
    path: string,
    description: string,
): void {
    const key = folderKey(workspaceId, path);

    takeReadTurn(key);
    keepFolderDescription(key, description);
    PENDING.schedule(key, { workspaceId, path, description });
}

/**
 * Writes now what waits for a group, before its file is read again. Answers `false` when disk
 * did not take it, and the file is not to be read over what was typed.
 */
export async function flushFolderDescriptionWrite(
    workspaceId: string,
    path: string,
): Promise<boolean> {
    const key = folderKey(workspaceId, path);

    await PENDING.flush(key);

    return !REFUSED.has(key);
}

async function writeNow(
    key: string,
    { workspaceId, path, description }: DescriptionWrite,
): Promise<void> {
    const result = await bridge.collections.writeSettings({
        workspaceId,
        path,
        patch: { description },
    });

    if (!result.ok) {
        REFUSED.add(key);
        docsStore.getState().setError(result.error.code);

        return;
    }

    REFUSED.delete(key);
}
