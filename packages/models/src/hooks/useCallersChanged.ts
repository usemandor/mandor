import { useRepoChanged } from '@mandor/shell';
import { useState } from 'react';

/** The areas whose files can call a component of each kind. */
const CALLERS = {
    model: new Set<string>(['collections', 'connection', 'model', 'response']),
    response: new Set<string>(['collections']),
} as const;

/**
 * How many times a thing that can call a component of that kind changed on disk while this is
 * drawn: what counts or lists the uses depends on it, and reads them again.
 */
export function useCallersChanged(kind: keyof typeof CALLERS, workspaceId: string): number {
    const [changes, setChanges] = useState(0);

    useRepoChanged(
        (entity) =>
            CALLERS[kind].has(entity.area) &&
            'workspaceId' in entity &&
            entity.workspaceId === workspaceId,
        () => {
            setChanges((seen) => seen + 1);
        },
    );

    return changes;
}
