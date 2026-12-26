import { useMessages } from '@mandor/i18n';
import { useToast } from '@mandor/ui';
import { useCallback } from 'react';

import { exportRunStore } from '../export-run-store.js';

/** Lets the card of an export go; one that was written says so as it does. */
export function useExportLand(): () => void {
    const messages = useMessages('export');
    const toast = useToast();

    return useCallback(() => {
        const { clear, run } = exportRunStore.getState();

        if (run?.stage === 'finished') {
            toast.notify({ title: messages('saved'), tone: 'success' });
        }

        clear();
    }, [messages, toast]);
}
