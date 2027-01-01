import type { ErrorCode } from '@mandor/ipc';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import type { Heard, HeardEnding } from '../../../response/lib/heard-context.js';
import { liveStore } from '../lib/live-store.js';
import type { SendEntry } from '../responses.slice.js';

/** What each state of a send without an error says of the end of what was heard of it. */
const ENDING_OF_STATE: Record<'done' | 'idle' | 'sending', HeardEnding | undefined> = {
    done: 'closed',
    idle: undefined,
    sending: undefined,
};

/** The errors that are no cut: a send the user stopped. */
const ENDING_OF_ERROR: Partial<Record<ErrorCode, HeardEnding>> = { 'request-aborted': 'stopped' };

function endingOf(entry: SendEntry): HeardEnding | undefined {
    if ('error' in entry) {
        return ENDING_OF_ERROR[entry.error] ?? 'cut';
    }

    return ENDING_OF_STATE[entry.state];
}

/** The events heard of the send of a resource; nothing for an answer that brought none. */
export function useHeard(entry: SendEntry): Heard | undefined {
    const sendId = 'sendId' in entry ? entry.sendId : undefined;
    const run = useStore(liveStore, (state) =>
        sendId === undefined ? undefined : state.runs[sendId],
    );
    const arriving = entry.state === 'sending';
    const ending = endingOf(entry);

    return useMemo(
        () => (run?.head === undefined ? undefined : { ...run.heard, arriving, ending }),
        [run, arriving, ending],
    );
}
