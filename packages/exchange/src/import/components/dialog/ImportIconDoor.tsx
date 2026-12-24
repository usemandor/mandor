import type { InteropScope } from '@mandor/interop-core';
import { useMessages } from '@mandor/i18n';
import { useShellStore } from '@mandor/shell';
import { IconButton } from '@mandor/ui';
import type { ReactNode } from 'react';

type ImportIconDoorProps = {
    onOpen: () => void;
    scope: InteropScope;
};

/**
 * What the door of each scope says, and whether it waits for a workspace: a collection has nowhere
 * to go before one is open, a workspace makes its own.
 */
const DOORS = {
    collection: { label: 'title', needsWorkspace: true },
    workspace: { label: 'workspace', needsWorkspace: false },
} as const satisfies Record<InteropScope, { label: string; needsWorkspace: boolean }>;

/**
 * The door of an import: an icon beside the way in that makes by hand what it brings, on the
 * heading of the collections and on the head of the workspaces page.
 */
export function ImportIconDoor({ onOpen, scope }: ImportIconDoorProps): ReactNode {
    const messages = useMessages('import');
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const door = DOORS[scope];

    return (
        <IconButton
            disabled={door.needsWorkspace && workspaceId === null}
            disabledReason={messages(door.label)}
            icon="import"
            label={messages(door.label)}
            onClick={onOpen}
            size="sm"
        />
    );
}
