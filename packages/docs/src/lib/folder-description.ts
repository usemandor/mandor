import { parseResourceUri } from '@mandor/schema';
import { bridge, onceOnDisk } from '@mandor/shell';

import { docsStore } from '../docs-store.js';
import { takeReadTurn } from './take-read-turn.js';

/** One read in flight per place: a second view of the same folder shares it. */
const inFlight = new Map<string, Promise<void>>();

/** The key the words of a group are kept under: its workspace and its path. */
export function folderKey(workspaceId: string, path: string): string {
    return `${workspaceId}\n${path}`;
}

/** Keeps the words of a group as the window shows them, before or after they reach the disk. */
export function keepFolderDescription(key: string, text: string): void {
    docsStore.setState((state) => ({
        folderDescriptions: { ...state.folderDescriptions, [key]: text },
    }));
}

/**
 * Reads the words of a collection or folder from the first level of its chain: the group itself.
 * A refusal keeps what was there, and so does typing while the read is on its way; a group that
 * says nothing reads as empty.
 */
export function loadFolderDescription(workspaceId: string, path: string): Promise<void> {
    const key = folderKey(workspaceId, path);
    const asked = inFlight.get(key);

    if (asked !== undefined) {
        return asked;
    }

    const read = readDescription(key, workspaceId, path).finally(() => {
        inFlight.delete(key);
    });

    inFlight.set(key, read);

    return read;
}

/**
 * Resolves once no read of the group is on its way: one that is may have left the disk before
 * the change that asks for another.
 */
export async function folderReadSettled(workspaceId: string, path: string): Promise<void> {
    await Promise.allSettled([inFlight.get(folderKey(workspaceId, path))]);
}

async function readDescription(key: string, workspaceId: string, path: string): Promise<void> {
    const latest = takeReadTurn(key);
    // A folder still on its way is read once it is there, and where it ended up.
    const result = await onceOnDisk(workspaceId, path, (now) =>
        bridge.collections.chain({ workspaceId, parentPath: now }),
    );

    if (result?.ok && latest()) {
        keepFolderDescription(key, result.value[0]?.settings.description ?? '');
    }
}

/** Every group of the workspace read so far or being read. */
export function knownFolders(workspaceId: string): string[] {
    const kept = Object.keys(docsStore.getState().folderDescriptions);

    return [...new Set([...kept, ...inFlight.keys()])]
        .filter((key) => key.startsWith(`${workspaceId}\n`))
        .map((key) => key.slice(workspaceId.length + 1));
}

/** The group the resource of a folder tab names; nothing for any other resource. */
export function folderOf(resource: string): { workspaceId: string; path: string } {
    const parts = parseResourceUri(resource);

    if (parts.scope !== 'workspace') {
        return { workspaceId: '', path: '' };
    }

    return { workspaceId: parts.workspace, path: parts.path };
}
