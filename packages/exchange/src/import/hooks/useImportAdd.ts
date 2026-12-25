import type { InteropScope } from '@mandor/interop-core';
import type { ErrorCode, ImportAdd, ImportDoor } from '@mandor/ipc';
import { bridge, fireAndForget, useShellStore } from '@mandor/shell';
import { useState } from 'react';

import { askImportRows } from '../import-rows-store.js';

/** Where documents come from: a dialog of the system, or what was dropped. */
export type ImportSource = ImportAdd['from'];

/** A way being asked for while main looks for the documents, `drop` for what was let go. */
export type Asking = 'drop' | 'files' | 'folder';

/** The door each scope lets documents in by; a collection has none until a workspace is open. */
const DOORS: Record<InteropScope, (workspaceId: string | null) => ImportDoor | null> = {
    collection: (workspaceId) =>
        workspaceId === null ? null : { scope: 'collection', workspaceId },
    workspace: () => ({ scope: 'workspace' }),
};

type ImportAddition = {
    add: (from: ImportSource) => void;
    /** The ways that wait for an answer, once each time they were asked. */
    asking: readonly Asking[];
    /** Why the last ones did not enter the list, until more are added. */
    refused: ErrorCode | null;
};

/**
 * Adds documents to the list through the door the dialog was opened by. A way is `asking` until
 * main has found its documents and they are in the list, so nobody takes the list for complete
 * in between.
 */
export function useImportAdd(scope: InteropScope): ImportAddition {
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const [asking, setAsking] = useState<readonly Asking[]>([]);
    const [refused, setRefused] = useState<ErrorCode | null>(null);

    async function ask(door: ImportDoor, from: ImportSource): Promise<void> {
        const way = typeof from === 'string' ? from : 'drop';

        setRefused(null);
        setAsking((ways) => [...ways, way]);

        try {
            const result = await bridge.import.add({ door, from });

            if (result.ok) {
                await askImportRows();
            } else {
                setRefused(result.error.code);
            }
        } finally {
            setAsking((ways) => ways.toSpliced(ways.indexOf(way), 1));
        }
    }

    const add = (from: ImportSource): void => {
        const door = DOORS[scope](workspaceId);

        if (door !== null) {
            fireAndForget(ask(door, from));
        }
    };

    return { add, asking, refused };
}
