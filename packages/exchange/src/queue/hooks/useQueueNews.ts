import { useMessages } from '@mandor/i18n';
import type { ImportRow } from '@mandor/ipc';
import { fireAndForget, writeConsole } from '@mandor/shell';
import { useEffect, useEffectEvent } from 'react';

import { importRowsStore } from '../../import/import-rows-store.js';
import { problemDetail, problemWords } from '../../import/lib/problem-words.js';
import { queueStore } from '../queue-store.js';

/**
 * What a row that changes state asks of the window: what was sent to a workspace of its own opens
 * it as the first document lands, and what main adds about a failure is written to the console.
 */
export function useQueueNews(onWorkspaceLanded: (workspaceId: string) => Promise<void>): void {
    const messages = useMessages('import');

    function open(row: ImportRow): void {
        const { opened, opening } = queueStore.getState();

        if (row.landed !== null && opening.some((ids) => ids.has(row.id))) {
            opened(row.id);
            fireAndForget(onWorkspaceLanded(row.landed.workspaceId));
        }
    }

    function log({ name, problem }: ImportRow): void {
        const detail = problemDetail(problem);

        if (problem !== null && detail !== undefined) {
            const text = `${name}: ${problemWords(messages, problem)}`;

            writeConsole([{ level: 'error', text, detail }]);
        }
    }

    const told = useEffectEvent((row: ImportRow) => {
        const tells: Partial<Record<ImportRow['state'], (row: ImportRow) => void>> = {
            done: open,
            failed: log,
        };

        tells[row.state]?.(row);
    });

    useEffect(
        () =>
            importRowsStore.subscribe((state, before) => {
                for (const id of state.ids) {
                    const row = state.byId[id];

                    if (row !== undefined && row.state !== before.byId[id]?.state) {
                        told(row);
                    }
                }
            }),
        [],
    );
}
