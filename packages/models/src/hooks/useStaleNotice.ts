import { useMessages } from '@mandor/i18n';
import { originName, sectionKey, shellStore } from '@mandor/shell';
import { useToast } from '@mandor/ui';
import { useEffect } from 'react';
import { useStore } from 'zustand';

import { modelResource } from '../lib/model-resource.js';
import { openModel } from '../lib/open-model.js';
import { READING_STRIP } from '../lib/reading-strip.js';
import { modelsStore } from '../models-store.js';

/** Says, once per rename, how many scripts still call the model by the name it had. */
export function useStaleNotice(): void {
    const messages = useMessages('models');
    const toast = useToast();
    const stale = useStore(modelsStore, (state) => state.stale);

    useEffect(() => {
        if (stale === null) {
            return;
        }

        const { workspaceId, name, count } = stale;

        modelsStore.getState().setStale(null);
        toast.notify({
            title: messages('staleScripts', { count, name }),
            tone: 'warning',
            action: {
                label: messages('seeUses'),
                onSelect: () => {
                    const resource = modelResource(originName(), workspaceId, name);

                    shellStore.getState().setSection(sectionKey(resource, READING_STRIP), 'uses');
                    openModel(name, { workspaceId });
                },
            },
        });
    }, [messages, stale, toast]);
}
