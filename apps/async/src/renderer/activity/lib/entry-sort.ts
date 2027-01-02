import { localEndOf, type ActivityRecord } from '@mandor/ipc';

import {
    pickByKind,
    type ActivityEntry,
    type ByEntryKind,
    type ConnectionMessage,
} from '../activity-entry.js';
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

/** What an entry of the activity is, which decides its mark. */
export type EntrySort =
    | MessageSort
    | 'broker-left'
    | 'refused'
    | 'connected'
    | 'disconnected'
    | 'fault'
    | 'script'
    | 'broken-script';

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

/** What a broker says of the connection: that it took it, or that it is letting it go. */
const SORT_OF_NOTICE = { connected: 'broker', disconnected: 'broker-left' } as const;

/** The answers to a subscription that turned down what was asked. */
const TURNED_DOWN: ReadonlySet<ConnectionMessage['subscription']> = new Set([
    'refused',
    'unsubscribe-refused',
] as const);

/** Whether a broker turned down a publish, a subscription, or whatever its ERROR answers. */
function isRefused({ confirmation, refused, subscription }: ConnectionMessage): boolean {
    return refused === true || confirmation === 'refused' || TURNED_DOWN.has(subscription);
}

/** What a message is, and what the broker made of it: that tells more than the way it went. */
function outcomeSortOf(record: ConnectionMessage): EntrySort {
    if (isRefused(record)) {
        return 'refused';
    }

    const { broker } = record;

    return broker === undefined ? messageSortOf(record) : SORT_OF_NOTICE[broker.kind];
}

const SORT_OF_KIND: ByEntryKind<EntrySort> = {
    'connection-message': (entry) => outcomeSortOf(entry.detail),
    'connection-fault': () => 'fault',
    'connection-status': (entry) => entry.detail.status,
    'connection-script': (entry) => (entry.detail.error === undefined ? 'script' : 'broken-script'),
};

export function entrySortOf(entry: ActivityEntry): EntrySort {
    return pickByKind(SORT_OF_KIND, entry);
}
