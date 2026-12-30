import type { ErrorCode } from '@mandor/ipc';
import { bridge, createPendingWrites, onceOnDisk } from '@mandor/shell';

import type { TypedChainEdit } from '../env.slice.js';
import { chainKey } from './chain-key.js';
import { reloadFolderChains } from './folder-chains.js';
import { forgetTyped, showTyped } from './typed-chain-edits.js';

/** What a tab of a folder edits here: its variables have a write of their own. */
export type FolderSettingsEdit = Omit<TypedChainEdit, 'variables'>;

type SettingsWrite = {
    workspaceId: string;
    path: string;
    edit: FolderSettingsEdit;
    onRefused: (code: ErrorCode) => void;
};

const PENDING = createPendingWrites<string, SettingsWrite>((key, write) => inTurn(key, write));

/** The last write of each group, so the next one waits for it to land. */
const LAST_WRITE = new Map<string, Promise<void>>();

/**
 * Shows the edit at once in the chain every field of the group reads, and writes it a moment
 * after the last key. What one pause gathers leaves as one patch. A refusal is told, and the
 * screen goes back to what the disk holds.
 */
export function scheduleFolderSettingsWrite(
    workspaceId: string,
    path: string,
    edit: FolderSettingsEdit,
    onRefused: (code: ErrorCode) => void,
): void {
    const key = chainKey(workspaceId, path);
    const gathered = { ...PENDING.waiting(key)?.edit, ...edit };

    showTyped(key, edit);
    PENDING.schedule(key, { workspaceId, path, edit: gathered, onRefused });
}

/**
 * One write at a time per group: two in flight can land the wrong way round and leave on disk a
 * value already typed over. A write that broke does not stop the ones after it.
 */
function inTurn(key: string, write: SettingsWrite): Promise<void> {
    const go = (): Promise<void> => writeNow(key, write);
    const last = LAST_WRITE.get(key);
    // With none before it, it starts as it is asked: what its folder waits for is what is on its
    // way right now.
    const turn = (last === undefined ? go() : last.then(go, go)).finally(() => {
        if (LAST_WRITE.get(key) === turn) {
            LAST_WRITE.delete(key);
        }
    });

    LAST_WRITE.set(key, turn);

    return turn;
}

async function writeNow(key: string, write: SettingsWrite): Promise<void> {
    const { workspaceId, path, edit, onRefused } = write;
    const result = await onceOnDisk(workspaceId, path, (now) =>
        bridge.collections.writeSettings({ workspaceId, path: now, patch: editForFile(edit) }),
    );

    // The folder never got there: what was typed stays, and whoever lost it already said so.
    if (result === null) {
        return;
    }

    if (!result.ok) {
        onRefused(result.error.code);
        forgetTyped(key, edit);
    }

    // Every item under the group reads a chain that holds it: they all hear the new values.
    await reloadFolderChains(workspaceId);

    // Let go only once the read is on screen: a line half typed, which the file did not get, stays
    // where it was being written.
    forgetTyped(key, edit);
}

/** A line half typed is what the user sees while writing it; the file gets the named ones. */
function editForFile(edit: FolderSettingsEdit): FolderSettingsEdit {
    if (edit.headers === undefined) {
        return edit;
    }

    return { ...edit, headers: edit.headers.filter((line) => line.key !== '') };
}
