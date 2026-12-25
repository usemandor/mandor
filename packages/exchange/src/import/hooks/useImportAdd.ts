import type { InteropScope } from '@mandor/interop-core';
import type { ImportAdd, ImportDoor } from '@mandor/ipc';
import { bridge, fireAndForget, useFailureToast, useShellStore } from '@mandor/shell';
import { useState } from 'react';

/** Where documents come from: a dialog of the system, or what was dropped. */
export type ImportSource = ImportAdd['from'];

/** The way being asked for while main looks for the documents, `drop` for what was let go. */
export type Asking = 'drop' | 'files' | 'folder' | null;

/** The door each scope lets documents in by; a collection has none until a workspace is open. */
const DOORS: Record<InteropScope, (workspaceId: string | null) => ImportDoor | null> = {
    collection: (workspaceId) =>
        workspaceId === null ? null : { scope: 'collection', workspaceId },
    workspace: () => ({ scope: 'workspace' }),
};

/**
 * Adds documents to the list through the door the dialog was opened by. Main answers once it has
 * found them, so until then `asking` says which way is waiting; the rows arrive on their own.
 */
export function useImportAdd(scope: InteropScope): {
    add: (from: ImportSource) => void;
    asking: Asking;
} {
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const fail = useFailureToast();
    const [asking, setAsking] = useState<Asking>(null);

    async function ask(door: ImportDoor, from: ImportSource): Promise<void> {
        setAsking(typeof from === 'string' ? from : 'drop');

        const result = await bridge.import.add({ door, from });

        setAsking(null);

        if (!result.ok) {
            fail(result.error.code);
        }
    }

    const add = (from: ImportSource): void => {
        const door = DOORS[scope](workspaceId);

        if (door !== null) {
            fireAndForget(ask(door, from));
        }
    };

    return { add, asking };
}
