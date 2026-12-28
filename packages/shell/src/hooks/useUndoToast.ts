import { useMessages } from '@mandor/i18n';
import type { ChangesRestoreRequest } from '@mandor/ipc';
import { useToast } from '@mandor/ui';
import { useCallback } from 'react';

import { bridge } from '../bridge.js';
import { useGoBack } from './useGoBack.js';

/** What a notice says about something deleted, and how to ask for it back. */
export type Removal = Omit<ChangesRestoreRequest, 'rename'> & {
    title: string;
};

/** Tells that something was deleted, with the way back in the same notice. */
export function useUndoToast(): (removal: Removal) => void {
    const messages = useMessages('shell');
    const { notify } = useToast();
    const goBack = useGoBack();

    return useCallback(
        ({ title, ...asked }: Removal): void => {
            notify({
                title,
                tone: 'removed',
                action: {
                    label: messages('undo'),
                    onSelect: () => {
                        goBack({ ask: (rename) => bridge.changes.restore({ ...asked, rename }) });
                    },
                },
            });
        },
        [goBack, messages, notify],
    );
}
