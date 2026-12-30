import { ImportIcon } from '@mandor/icons';
import type { InteropScope } from '@mandor/interop-core';
import { useMessages } from '@mandor/i18n';
import { useShellStore } from '@mandor/shell';
import { Button, EmptyAction, IconButton } from '@mandor/ui';
import type { ComponentType, ReactNode } from 'react';

/** Where the door stands: in the band of what it fills, or among the lines of an empty region. */
export type ImportPlace = 'band' | 'empty';

type ImportDoorProps = {
    onOpen: () => void;
    place?: ImportPlace | undefined;
    scope: InteropScope;
};

type DoorFaceProps = {
    disabled: boolean;
    label: string;
    onOpen: () => void;
};

/**
 * What the door of each scope says, and whether it waits for a workspace: a
 * collection has nowhere to go before one is open, a workspace makes its own. On the heading of
 * the collections it is a glyph; on the head of the workspaces page it says its verb.
 */
const DOORS = {
    collection: { label: 'title', needsWorkspace: true },
    workspace: { label: 'workspace', needsWorkspace: false },
} as const satisfies Record<InteropScope, { label: string; needsWorkspace: boolean }>;

const FACES: Readonly<Record<ImportPlace, Record<InteropScope, ComponentType<DoorFaceProps>>>> = {
    band: { collection: IconFace, workspace: WordFace },
    empty: { collection: LineFace, workspace: LineFace },
};

/** The door of an import, beside the way in that makes by hand what it brings. */
export function ImportDoor({ onOpen, place = 'band', scope }: ImportDoorProps): ReactNode {
    const messages = useMessages('import');
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const { label, needsWorkspace } = DOORS[scope];
    const Face = FACES[place][scope];

    return (
        <Face
            disabled={needsWorkspace && workspaceId === null}
            label={messages(label)}
            onOpen={onOpen}
        />
    );
}

function IconFace({ disabled, label, onOpen }: DoorFaceProps) {
    return (
        <IconButton
            disabled={disabled}
            disabledReason={label}
            icon="import"
            label={label}
            onClick={onOpen}
            size="sm"
        />
    );
}

function WordFace({ disabled, label, onOpen }: DoorFaceProps) {
    const messages = useMessages('import');

    return (
        <Button aria-label={label} disabled={disabled} onClick={onOpen}>
            <ImportIcon size="sm" />
            {messages('import')}
        </Button>
    );
}

function LineFace({ disabled, label, onOpen }: DoorFaceProps) {
    return (
        <EmptyAction disabled={disabled} icon="import" onClick={onOpen}>
            {label}
        </EmptyAction>
    );
}
