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

/** Whether nothing sent stays in the workspace on screen, so whoever sent it is taken there. */
function landsElsewhere(scope: InteropScope, ids: readonly string[]): boolean {
    const { byId } = importRowsStore.getState();

    return scope === 'workspace' || ids.every((id) => byId[id]?.holds === 'workspace');
}

type ImportStartOptions = {
    onClose: () => void;
    /** Documents are still being found or read. */
    reading: boolean;
    scope: InteropScope;
    /** How many things the dialog says did not enter: a document, or the last ones added. */
    trouble: number;
};

/**
 * Starts the import of what is marked: the dialog goes at once and what it did not take is
 * forgotten. With documents still being found or read it waits, `waiting`, and starts them all
 * together when the last is read; closing the dialog meanwhile starts nothing. Trouble that came
 * up in that wait was seen by nobody, so the dialog stays with it.
 */
export function useImportStart({ onClose, reading, scope, trouble }: ImportStartOptions): {
    start: () => void;
    waiting: boolean;
} {
    const fail = useFailureToast();
    // The trouble there was when the import was asked for with documents still on their way.
    const [asked, setAsked] = useState<{ trouble: number } | null>(null);
    const answered = useRef(asked);
    // A second click while the dialog goes must not start the same documents again.
    const gone = useRef(false);

    async function send(): Promise<void> {
        const documents = markedDocuments();

        if (documents.length === 0) {
            return;
        }

        const ids = documents.map(({ id }) => id);

        queueStore.getState().started(ids, landsElsewhere(scope, ids));

        const result = await bridge.import.start({ documents });

        if (!result.ok) {
            fail(result.error.code);
        }
    }

    async function sendAndForget(): Promise<void> {
        await send();
        await bridge.import.forget({ ids: 'unstarted' });
    }

    function go(): void {
        if (!gone.current) {
            gone.current = true;
            onClose();
            fireAndForget(sendAndForget());
        }
    }

    // The last document being read is told by main, not by anything done here.
    useEffect(() => {
        if (asked === null || reading || answered.current === asked) {
            return;
        }

        answered.current = asked;

        if (trouble > asked.trouble) {
            fireAndForget(send());

            return;
        }

        go();
    });

    const start = (): void => {
        if (reading) {
            setAsked({ trouble });

            return;
        }

        go();
    };

    return { start, waiting: asked !== null && reading };
}
