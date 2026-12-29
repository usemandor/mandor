import { useMessages } from '@mandor/i18n';
import { useToast } from '@mandor/ui';
import { useEffect } from 'react';
import { useStore } from 'zustand';

import { modelsStore } from '../models-store.js';

const TITLES = {
    written: 'sharedWritten',
    renamed: 'sharedRenamed',
    detached: 'sharedDetached',
} as const;

/** Says what a change made from a request did with its shared response: none goes unsaid. */
export function useSharedNotice(): void {
    const messages = useMessages('models');
    const toast = useToast();
    const notice = useStore(modelsStore, (state) => state.notice);

    useEffect(() => {
        if (notice === null) {
            return;
        }

        modelsStore.getState().setNotice(null);
        toast.notify({ title: messages(TITLES[notice.kind], { name: notice.name }), tone: 'info' });
    }, [messages, notice, toast]);
}
