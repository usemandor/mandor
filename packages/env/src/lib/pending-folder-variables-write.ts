import type { ErrorCode } from '@mandor/ipc';
import type { Variable } from '@mandor/schema';
import { bridge, createPendingWrites } from '@mandor/shell';

import { chainKey, reloadFolderChains } from './folder-chains.js';
import { forgetTyped, showTyped } from './typed-chain-edits.js';
import { writableVariables } from './writable-variables.js';

type VariablesWrite = {
    workspaceId: string;
    path: string;
    /** The list as it is on screen, with the rows the file does not get yet. */
    typed: Variable[];
    variables: Variable[];
    onRefused: (code: ErrorCode) => void;
};

const PENDING = createPendingWrites<string, VariablesWrite>((key, write) => writeNow(key, write));

/**
 * Shows the variables of a group at once in the chain every field of it reads, and writes them a
 * moment after the last key, like an environment. A list that cannot be written yet — a line
 * with a name Mandor cannot use — stays on screen and waits. A refusal is told, and the screen
 * goes back to what the disk holds.
 */
export function scheduleFolderVariablesWrite(
    workspaceId: string,
    path: string,
    variables: readonly Variable[],
    onRefused: (code: ErrorCode) => void,
): void {
    const key = chainKey(workspaceId, path);
    const typed = [...variables];
    const writable = writableVariables(variables);

    showTyped(key, { variables: typed });

    if (writable === null) {
        PENDING.cancel(key);

        return;
    }

    PENDING.schedule(key, { workspaceId, path, typed, variables: writable, onRefused });
}

/** Writes now what waits for a group, before its chain is read again. */
export function flushFolderVariablesWrite(workspaceId: string, path: string): Promise<void> {
    return PENDING.flush(chainKey(workspaceId, path));
}

async function writeNow(key: string, write: VariablesWrite): Promise<void> {
    const { workspaceId, path, typed, variables, onRefused } = write;
    const result = await bridge.collections.writeSettings({
        workspaceId,
        path,
        patch: { variables },
    });

    if (!result.ok) {
        onRefused(result.error.code);
        forgetTyped(key, { variables: typed });
    }

    // Every item under the group reads a chain that holds it: they all hear the new values.
    await reloadFolderChains(workspaceId);
    forgetTyped(key, { variables: typed });
}
