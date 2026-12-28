import { WarningIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import type { ChangedEntity } from '@mandor/schema';
import { MenuItem, MenuSeparator } from '@mandor/ui';

import { openConflicts } from '../../conflict/open-conflicts.js';
import { selectConflictFor } from '../../conflicts.slice.js';
import { useShellStore } from '../../hooks/useShellStore.js';

type ConflictMenuItemProps = { entity: ChangedEntity };

/** The first line of the menu of an entity that clashes: the way to the page that answers it. */
export function ConflictMenuItem({ entity }: ConflictMenuItemProps) {
    const messages = useMessages('shell');
    const id = useShellStore((state) => selectConflictFor(state, entity)?.id);

    if (id === undefined) {
        return null;
    }

    return (
        <>
            <MenuItem
                onSelect={() => {
                    openConflicts(id);
                }}
            >
                <WarningIcon />
                {messages('resolveConflict')}
            </MenuItem>
            <MenuSeparator />
        </>
    );
}
