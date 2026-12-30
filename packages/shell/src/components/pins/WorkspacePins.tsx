import { useEffect, useEffectEvent } from 'react';

import { fireAndForget } from '../../fire-and-forget.js';
import { useFailureToast } from '../../hooks/useFailureToast.js';
import { useRepoChanged } from '../../hooks/useRepoChanged.js';
import { useShellStore } from '../../hooks/useShellStore.js';
import { reloadPins, openPins } from '../../pins/load-pins.js';

/**
 * The pins of the open workspace, read when it opens and again when its trees change on disk
 * without the window. It draws nothing: the rows draw their own.
 */
export function WorkspacePins() {
    const notifyFailure = useEffectEvent(useFailureToast());
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const read = useEffectEvent(async (opened: string) => {
        const answer = await openPins(opened);

        if (!answer.ok) {
            notifyFailure(answer.error.code);
        }
    });

    useEffect(() => {
        if (workspaceId !== null) {
            fireAndForget(read(workspaceId));
        }
    }, [workspaceId]);

    useRepoChanged(
        (entity) =>
            (entity.area === 'collections' || entity.area === 'doc' || entity.area === 'model') &&
            entity.workspaceId === workspaceId,
        () => {
            if (workspaceId !== null) {
                fireAndForget(reloadPins(workspaceId));
            }
        },
    );

    return null;
}
