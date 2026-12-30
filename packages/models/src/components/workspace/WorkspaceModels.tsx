import {
    fireAndForget,
    useFailureToast,
    useFoldedSections,
    useRepoChanged,
    useShellStore,
} from '@mandor/shell';
import { useEffect, useEffectEvent, useRef } from 'react';
import { useStore } from 'zustand';

import { useSharedNotice } from '../../hooks/useSharedNotice.js';
import { useStaleNotice } from '../../hooks/useStaleNotice.js';
import { loadModels } from '../../lib/load-models.js';
import { refreshModels } from '../../lib/refresh-models.js';
import { modelsStore } from '../../models-store.js';
import { MODELS_SECTION_ID } from '../sidebar/ModelsSection.js';

/**
 * The models of the open workspace, listed when it opens and again each time its section unfolds,
 * and kept up with what changes on disk. It draws nothing: the tabs and the sidebar read the
 * store. It is also the voice of what a write to the models was refused with.
 */
export function WorkspaceModels(): null {
    const notifyFailure = useEffectEvent(useFailureToast());
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const unfolded = !useFoldedSections().includes(MODELS_SECTION_ID);
    const error = useStore(modelsStore, (state) => state.error);
    const listed = useRef<string | null | undefined>(undefined);

    useStaleNotice();
    useSharedNotice();

    useEffect(() => {
        let active = true;
        const moved = listed.current !== workspaceId;

        listed.current = workspaceId;

        if (moved) {
            modelsStore.getState().forgetTree();
            modelsStore.getState().forgetSchemas();
        }

        if (workspaceId !== null && (moved || unfolded)) {
            fireAndForget(
                loadModels(workspaceId).then((result) => {
                    if (active && !result.ok) {
                        notifyFailure(result.error.code);
                    }
                }),
            );
        }

        return () => {
            active = false;
        };
    }, [workspaceId, unfolded]);

    useRepoChanged(
        (entity) =>
            (entity.area === 'model' || entity.area === 'response') &&
            entity.workspaceId === workspaceId,
        (changes) => {
            if (workspaceId !== null) {
                refreshModels(workspaceId, changes);
            }
        },
    );

    useEffect(() => {
        if (error === null) {
            return;
        }

        notifyFailure(error, modelsStore.getState().errorDetail);
        modelsStore.getState().setError(null);
    }, [error]);

    return null;
}
