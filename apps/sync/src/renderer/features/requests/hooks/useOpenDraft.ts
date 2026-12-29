import { useMessages } from '@mandor/i18n';
import type { HistoryDraft } from '@mandor/ipc';
import { shellStore, writeConsole } from '@mandor/shell';
import { useCallback } from 'react';

import { REQUEST_KIND_WORD } from '../lib/loose-resource.js';
import { openLooseRequest } from '../lib/open-loose-request.js';

type Labels = ReturnType<typeof useMessages<'requests'>>;

/** A body that was a file has no name to tell; a file of a form keeps the one it was sent with. */
function lineOf(file: string, labels: Labels): string {
    if (file === '') {
        return labels('sentBodyFile');
    }

    return labels('curlNotice.formFileCopy', { subject: file });
}

/**
 * Opens what a send left as a request saved nowhere. The files it sent stay behind, and the
 * console says which, as it does for a pasted curl.
 */
export function useOpenDraft(): (draft: HistoryDraft) => void {
    const labels = useMessages('requests');

    return useCallback(
        ({ files, item }: HistoryDraft) => {
            const word = labels(REQUEST_KIND_WORD[item.kind]);

            openLooseRequest(shellStore.getState().activeGroupId, item.kind, word, (blank) => {
                const lines = files.map((file) => lineOf(file, labels));

                if (lines.length > 0) {
                    writeConsole([{ level: 'warn', source: blank.name, text: lines.join('\n') }]);
                }

                return { ...item, name: blank.name };
            });
        },
        [labels],
    );
}
