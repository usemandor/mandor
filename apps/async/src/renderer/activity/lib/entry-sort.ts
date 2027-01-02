import { localEndOf, type ActivityRecord } from '@mandor/ipc';

import { pickByKind, type ActivityEntry, type ByEntryKind } from '../activity-entry.js';
import { isCallFailed, isCallNote } from './call-words.js';

/** What a message of the activity is, read from its record. */
export type MessageSort =
    | 'broker'
    | 'call'
    | 'call-failed'
    | 'ended'
    | 'lost-reply'
    | 'received'
    | 'reply'
    | 'sent'
    | 'subscription'
    | 'unanswered'
    | 'unsent';

/** What an entry of the activity is, which decides its mark and its words. */
export type EntrySort =
    MessageSort | 'connected' | 'disconnected' | 'fault' | 'script' | 'broken-script';

/** What the app says instead of a frame, by the mark main puts on it. */
const CUTS = [
    ['unsent', 'unsent'],
    ['lost', 'lost-reply'],
    ['timedOut', 'unanswered'],
] as const;

const SORT_OF_DIRECTION = { in: 'received', out: 'sent' } as const;

/** What a broker says that is no message, by the field that carries it. */
const NOTES = ['broker', 'subscription'] as const;

/**
 * The frame the app writes for an operation it lost is none that crossed, and neither is a send
 * that never left or the close of a wait; what answers to something sent is its reply.
 */
export function messageSortOf(record: ActivityRecord): MessageSort {
    if (localEndOf(record) !== undefined) {
        return 'ended';
    }

    const cut = CUTS.find(([mark]) => record[mark] === true);

    if (cut !== undefined) {
        return cut[1];
    }

    const note = NOTES.find((field) => record[field] !== undefined);

    if (note !== undefined) {
        return note;
    }

    if (isCallNote(record)) {
        return isCallFailed(record.grpc) ? 'call-failed' : 'call';
    }

    if (record.replyTo !== undefined) {
        return 'reply';
    }

    return SORT_OF_DIRECTION[record.direction];
}

const SORT_OF_KIND: ByEntryKind<EntrySort> = {
    'connection-message': (entry) => messageSortOf(entry.detail),
    'connection-fault': () => 'fault',
    'connection-status': (entry) => entry.detail.status,
    'connection-script': (entry) => (entry.detail.error === undefined ? 'script' : 'broken-script'),
};

export function entrySortOf(entry: ActivityEntry): EntrySort {
    return pickByKind(SORT_OF_KIND, entry);
}
