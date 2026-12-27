import type { ConflictSummary } from '@mandor/ipc';
import type { ChangedEntity } from '@mandor/schema';

import { originName } from '../origin-name.js';
import { shellStore } from '../shell-store.js';
import { conflictResource, conflictTabId } from './conflict-resource.js';

/**
 * The workspace a clash is shown under: the one it clashed in and, for the globals, which belong
 * to none, the one the window is on. Any other clash that names none has nowhere to be shown.
 */
function shownUnder(entity: ChangedEntity, current: string | null): string | null {
    if (entity.area === 'globals') {
        return current;
    }

    return 'workspaceId' in entity ? entity.workspaceId : null;
}

/**
 * Shows a clash in the centre, from wherever the person noticed it: a row, a tab, a notice, the
 * list of the origin. One tab per clash, so asking again finds the one that is open.
 */
export function openConflict(conflict: ConflictSummary): void {
    const shell = shellStore.getState();
    const workspaceId = shownUnder(conflict.entity, shell.activeWorkspaceId);

    if (workspaceId === null) {
        return;
    }

    shell.openTab(shell.activeGroupId, {
        id: conflictTabId(conflict.id),
        kind: 'conflict',
        resource: conflictResource(originName(), workspaceId, conflict.id),
    });
}
