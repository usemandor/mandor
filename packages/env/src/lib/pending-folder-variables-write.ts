import type { ErrorCode } from '@mandor/ipc';
import type { Variable } from '@mandor/schema';
import { bridge, createPendingWrites, onceOnDisk } from '@mandor/shell';

import { chainKey } from './chain-key.js';
import { reloadFolderChains } from './folder-chains.js';
import { forgetTyped, showTyped } from './typed-chain-edits.js';
import { fileList } from './writable-variables.js';

type VariablesWrite = {
    workspaceId: string;
    path: string;
    /** The list as it is on screen: what the file can take of it is decided as it leaves. */
    typed: Variable[];
    onRefused: (code: ErrorCode) => void;
};

const PENDING = createPendingWrites<string, VariablesWrite>((key, write) => writeNow(key, write));

/**
 * Shows the variables of a group at once in the chain every field of it reads, and writes them a
 * moment after the last key, like an environment. A line the file cannot take — a name Mandor
 * cannot use — stays on screen and keeps in the file what it had. A refusal is told, and the
 * screen goes back to what the disk holds.
 */
export function scheduleFolderVariablesWrite(
    workspaceId: string,
    path: string,
    variables: readonly Variable[],
    onRefused: (code: ErrorCode) => void,
): void {
    const key = chainKey(workspaceId, path);
    const typed = [...variables];

    showTyped(key, { variables: typed });
    PENDING.schedule(key, { workspaceId, path, typed, onRefused });
}

/** Writes now what waits for a group, before its chain is read again. */
export function flushFolderVariablesWrite(workspaceId: string, path: string): Promise<void> {
    return PENDING.flush(chainKey(workspaceId, path));
}

async function writeNow(key: string, write: VariablesWrite): Promise<void> {
    const { workspaceId, path, typed, onRefused } = write;
    const list = fileList(typed);
    const patch = { variables: list.variables };
    const result = await onceOnDisk(workspaceId, path, (now) =>
        bridge.collections.writeSettings({ workspaceId, path: now, patch }),
    );

    // The folder never got there: what was typed stays, and whoever lost it already said so.
    if (result === null) {
        return;
    }

    if (result.ok) {
        list.landed();
    } else {
        onRefused(result.error.code);
        forgetTyped(key, { variables: typed });
    }

    // Every item under the group reads a chain that holds it: they all hear the new values.
    await reloadFolderChains(workspaceId);

    // A list the file does not hold whole stays on screen, with the lines it did not take.
    if (list.whole) {
        forgetTyped(key, { variables: typed });
    }
}
