import type { FolderChainLevel, FolderChainSettings } from '@mandor/schema';
import { bridge, onceOnDisk } from '@mandor/shell';

import { envStore } from '../env-store.js';
import { withTyped } from './typed-chain-edits.js';

/** One identity for the empty chain, so a field that already showed none does not draw again. */
export const NO_CHAIN: FolderChainLevel[] = [];

/** One read in flight per place: a second field of the same tab waits for the first answer. */
const inFlight = new Map<string, Promise<void>>();

/** The key a chain is kept under: the workspace and the folder, never shown to anyone. */
export function chainKey(workspaceId: string, parentPath: string | null): string {
    return `${workspaceId}\n${parentPath ?? ''}`;
}

/**
 * What a collection or a folder says of itself as the window shows it this instant, what is being
 * typed included: for whoever acts later than the draw it was asked from.
 */
export function folderSettingsNow(
    workspaceId: string,
    path: string,
): FolderChainSettings | undefined {
    return envStore.getState().folderChains[chainKey(workspaceId, path)]?.[0]?.settings;
}

/**
 * Asks main for the chain above a place and keeps the answer. A refusal keeps what was there:
 * a field that lost its chain for a moment would repaint every token as missing.
 */
export function loadFolderChain(workspaceId: string, parentPath: string | null): Promise<void> {
    const key = chainKey(workspaceId, parentPath);
    const asked = inFlight.get(key);

    if (asked !== undefined) {
        return asked;
    }

    const read = readChain(key, workspaceId, parentPath).finally(() => {
        inFlight.delete(key);
    });

    inFlight.set(key, read);

    return read;
}

/** Reads again every chain of the workspace kept so far: what is on screen follows disk. */
export async function reloadFolderChains(workspaceId: string): Promise<void> {
    const keys = Object.keys(envStore.getState().folderChains);
    const mine = keys.filter((key) => key.startsWith(`${workspaceId}\n`));

    await Promise.all(
        mine.map(async (key) => {
            const parentPath = key.slice(workspaceId.length + 1);

            // An answer already on its way may have left the disk before what this one is for.
            await Promise.allSettled([inFlight.get(key)]);
            await loadFolderChain(workspaceId, parentPath === '' ? null : parentPath);
        }),
    );
}

async function readChain(
    key: string,
    workspaceId: string,
    parentPath: string | null,
): Promise<void> {
    // A folder still on its way is read once it is there, and where it ended up.
    const result = await onceOnDisk(workspaceId, parentPath ?? '', (now) =>
        bridge.collections.chain({ workspaceId, parentPath: now === '' ? null : now }),
    );

    if (result?.ok) {
        keep(key, result.value);
    }
}

/** What was typed and is not on file yet shows over the answer, in the same draw. */
function keep(key: string, levels: FolderChainLevel[]): void {
    const read = levels.length === 0 ? NO_CHAIN : levels;

    envStore.setState((state) => ({
        folderChains: { ...state.folderChains, [key]: withTyped(read, state.typedChains[key]) },
    }));
}
