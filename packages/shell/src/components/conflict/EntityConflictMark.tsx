import { useMessages } from '@mandor/i18n';
import type { ChangedEntity } from '@mandor/schema';
import { StatusDot } from '@mandor/ui';

import { selectConflictFor } from '../../conflicts.slice.js';
import { useShellStore } from '../../hooks/useShellStore.js';

type EntityConflictMarkProps = { entity: ChangedEntity };

/**
 * The amber dot an entity wears, in a tree, a list or a tab, while its changes wait for an
 * answer: shape and words, not colour alone. Nothing when nothing clashes on it.
 */
export function EntityConflictMark({ entity }: EntityConflictMarkProps) {
    const messages = useMessages('shell');
    const clashes = useShellStore((state) => selectConflictFor(state, entity) !== undefined);

    if (!clashes) {
        return null;
    }

    return <StatusDot label={messages('conflictMark')} state="warning" />;
}
