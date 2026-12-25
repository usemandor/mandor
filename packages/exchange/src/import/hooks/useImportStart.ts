import type { InteropScope } from '@mandor/interop-core';
import { bridge, fireAndForget, useFailureToast } from '@mandor/shell';
import { useEffect, useRef, useState } from 'react';

import { queueStore } from '../../queue/queue-store.js';
import { importRowsStore } from '../import-rows-store.js';

/** The documents that are read and still marked, each with the way it comes in. */
function markedDocuments() {
    const { byId, ids, unchecked, ways } = importRowsStore.getState();

    return ids
        .filter((id) => byId[id]?.state === 'ready' && !unchecked.has(id))
        .map((id) => ({ id, way: ways[id] ?? ('update' as const) }));
}

/**
 * Starts the import of what is marked: the dialog goes at once and what it did not take is
 * forgotten. With documents still being read it waits, `waiting`, and starts them all together
 * when the last is read; closing the dialog meanwhile starts nothing. The door's `scope` says
 * whether each document opens a workspace of its own when it lands.
 */
export function useImportStart(
    scope: InteropScope,
    onClose: () => void,
    reading: boolean,
): { start: () => void; waiting: boolean } {
    const fail = useFailureToast();
    const [waiting, setWaiting] = useState(false);
    // A second click while the dialog goes must not start the same documents again.
    const started = useRef(false);

    async function send(): Promise<void> {
        const documents = markedDocuments();

        onClose();

        if (documents.length > 0) {
            queueStore.getState().started(
                documents.map(({ id }) => id),
                scope === 'workspace',
            );

            const result = await bridge.import.start({ documents });

            if (!result.ok) {
                fail(result.error.code);
            }
        }

        await bridge.import.forget({ ids: 'unstarted' });
    }

    function sendOnce(): void {
        if (!started.current) {
            started.current = true;
            fireAndForget(send());
        }
    }

    // The last document being read is told by main, not by anything done here.
    useEffect(() => {
        if (waiting && !reading) {
            sendOnce();
        }
    });

    const start = (): void => {
        if (reading) {
            setWaiting(true);

            return;
        }

        sendOnce();
    };

    return { start, waiting };
}
