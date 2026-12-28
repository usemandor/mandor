import { useMessages } from '@mandor/i18n';
import { bridge, fireAndForget, shellStore } from '@mandor/shell';
import { useToast } from '@mandor/ui';
import { useEffect } from 'react';

import { conflictNotice } from '../lib/conflict-notice.js';

/**
 * Says so when a write or a merge kept a clash for a person to answer, with one notice for the
 * whole origin that offers the page where it is answered. The count is the one main lists as the
 * push arrives, and only the newest question is heard: nine clashes of one merge end as one
 * notice saying nine.
 */
export function useConflictToast(): void {
    const messages = useMessages('origins');
    const toast = useToast();

    useEffect(() => {
        let asked = 0;

        return bridge.repo.onConflictRecorded((push) => {
            const turn = ++asked;

            fireAndForget(
                bridge.conflict.list().then((answer) => {
                    if (turn !== asked) {
                        return;
                    }

                    toast.notify(
                        conflictNotice(
                            {
                                originId: shellStore.getState().activeOriginId,
                                waiting: answer.ok ? answer.value : [],
                                name: push.name,
                            },
                            {
                                resolve: messages('resolveConflict'),
                                named: (name) => messages('conflictRecorded', { name }),
                                unnamed: messages('conflictRecordedUnnamed'),
                                many: (count) => messages('conflictsRecorded', { count }),
                            },
                        ),
                    );
                }),
            );
        });
    }, [messages, toast]);
}
