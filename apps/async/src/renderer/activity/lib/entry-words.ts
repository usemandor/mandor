import { shortNameOf } from '@mandor/grpc-editor';
import { formatDuration, type useMessages } from '@mandor/i18n';
import type { ActivityRecord } from '@mandor/ipc';

import {
    pickByKind,
    type ActivityEntry,
    type ByEntryKind,
    type ConnectionMessage,
    type ConnectionStatusEntry,
} from '../activity-entry.js';
import { brokerFactsOf, noteWordsOf } from './broker-words.js';
import { callFrameFacts, callNoteWords, isCallNote } from './call-words.js';
import { messageSortOf, type MessageSort } from './entry-sort.js';

type Labels = ReturnType<typeof useMessages<'connections'>>;

/** What the interface says of one entry, the same wherever it is said. */
export type EntryWords = {
    /** What the entry is, in a word: the heading of its detail. */
    title: string;
    /** The event or the operation it is about, when it has one. */
    name: string | undefined;
    /** What the line leaves out: how long the answer took, how many arguments it carried. */
    facts: readonly string[];
    /** The one line its mark says when pointed at, and to whoever cannot see it. */
    hint: string;
};

type Said = { labels: Labels; language: string; written: string | undefined };

type SaidOfRecord = {
    labels: Labels;
    language: string;
    name: string | undefined;
    record: ConnectionMessage;
};

function joined(parts: readonly (string | undefined)[]): string {
    return parts.filter((part) => part !== undefined).join(' · ');
}

/** What a frame may be called: its item, and the method of its call or the event it travelled as. */
function candidatesOf(record: ActivityRecord, written: string | undefined) {
    if (record.grpc !== undefined) {
        return [record.origin, shortNameOf(record.grpc.method, record.grpc.method)];
    }

    if (record.event === undefined) {
        return [record.origin ?? written];
    }

    return [record.origin, record.event];
}

/**
 * The item the frame was written in and the event it travelled as, each said once. A frame that
 * travelled as none is called by its item, or by the event written inside its payload.
 */
function nameOf(
    record: ActivityRecord,
    labels: Labels,
    written: string | undefined,
): string | undefined {
    const candidates = candidatesOf(record, written);
    // An event the server named with nothing is still an event, and has no words to show.
    const names = [...new Set(candidates)].filter((name) => name !== undefined && name !== '');

    if (names.length > 0) {
        return names.join(' · ');
    }

    return record.graphql?.operationId === undefined ? undefined : labels('operationAnonymous');
}

/** An event carries one argument unless it says so: without it an empty preview looks lost. */
function argumentWords(args: number | undefined, labels: Labels): string[] {
    if (args === undefined) {
        return [];
    }

    return [
        args === 0 ? labels('eventNoArguments') : labels('eventArgumentCount', { count: args }),
    ];
}

/** A note is said by what the broker told: it has no payload to stand for it. */
function noteWords({ labels, name, record }: SaidOfRecord): EntryWords {
    const said = noteWordsOf(record, labels) ?? { facts: [], title: labels('directionIn') };

    return {
        facts: said.facts,
        hint: joined([said.title, name, ...said.facts]),
        name,
        title: said.title,
    };
}

function frameFacts({ labels, record }: SaidOfRecord): string[] {
    const late = record.late === true ? [labels('operationLate')] : [];
    const id =
        record.eventId === undefined ? [] : [labels('eventIdentified', { id: record.eventId })];

    return [
        ...argumentWords(record.args, labels),
        ...id,
        ...late,
        ...brokerFactsOf(record, labels),
        ...callFrameFacts(record, labels),
    ];
}

function frameWords(title: string, said: SaidOfRecord): EntryWords {
    const facts = frameFacts(said);

    return { facts, hint: joined([title, said.name, ...facts]), name: said.name, title };
}

function replyWords(said: SaidOfRecord): EntryWords {
    const { labels, language, name, record } = said;
    const title = labels('reply');
    const head = name === undefined ? title : labels('replyTo', { name });
    const facts = [
        ...(record.elapsedMs === undefined ? [] : [formatDuration(record.elapsedMs, language, 0)]),
        ...(record.lateReply === true ? [labels('ackLate')] : []),
        ...frameFacts(said),
    ];

    return { facts, hint: joined([head, ...facts]), name, title };
}

function unansweredWords({ labels, language, name, record }: SaidOfRecord): EntryWords {
    const title = labels('unanswered');
    const facts =
        record.elapsedMs === undefined ? [] : [formatDuration(record.elapsedMs, language, 0)];

    return { facts, hint: joined([title, name]), name, title };
}

/** What the drop cut short says what it is and what it was about: the line says the rest. */
function cutWords(title: string, { name }: SaidOfRecord): EntryWords {
    return { facts: [], hint: joined([title, name]), name, title };
}

/** An operation the socket dropped under is named by itself: it is no frame of either side. */
function endedWords({ labels, name }: SaidOfRecord): EntryWords {
    const operation = name ?? labels('operationAnonymous');

    return { facts: [], hint: operation, name: operation, title: labels('operation') };
}

/** What the app says of a call: it has no message to stand for it. */
function callWords({ labels, name, record }: SaidOfRecord): EntryWords {
    const { outcome, title, who } = isCallNote(record)
        ? callNoteWords(record.grpc, labels)
        : { outcome: [], title: labels('directionIn'), who: [] };

    // The line is cut at its end: how it ended goes before the method, which the band also names.
    return {
        facts: [...outcome, ...who],
        hint: joined([title, ...outcome, name, ...who]),
        name,
        title,
    };
}

const WORDS_OF_MESSAGE: Record<MessageSort, (said: SaidOfRecord) => EntryWords> = {
    broker: noteWords,
    call: callWords,
    'call-failed': callWords,
    ended: endedWords,
    'lost-reply': (said) => cutWords(said.labels('unanswered'), said),
    received: (said) => frameWords(said.labels('directionIn'), said),
    reply: replyWords,
    sent: (said) => frameWords(said.labels('directionOut'), said),
    subscription: noteWords,
    unanswered: unansweredWords,
    unsent: (said) => cutWords(said.labels('notSent'), said),
};

function plainWords(title: string): EntryWords {
    return { facts: [], hint: title, name: undefined, title };
}

const STATUS_WORDS = { connected: 'stateConnected', disconnected: 'stateDisconnected' } as const;

/** What the socket coming up or going down reads as: one its server disconnected says so. */
export function statusLabelOf({ byServer, status }: ConnectionStatusEntry['detail']) {
    if (byServer === true) {
        return 'stateDisconnectedByServer';
    }

    return STATUS_WORDS[status];
}

/** Coming up or going down, and for a stream that carried on, after which event. */
function statusWords(detail: ConnectionStatusEntry['detail'], labels: Labels): EntryWords {
    const { resumedAfter } = detail;
    const facts =
        resumedAfter === undefined ? [] : [labels('resumedAfterEvent', { id: resumedAfter })];
    const title = labels(statusLabelOf(detail));

    return { facts, hint: joined([title, ...facts]), name: undefined, title };
}

function wordsOfKind({ labels, language, written }: Said): ByEntryKind<EntryWords> {
    return {
        'connection-message': ({ detail }) =>
            WORDS_OF_MESSAGE[messageSortOf(detail)]({
                labels,
                language,
                name: nameOf(detail, labels, written),
                record: detail,
            }),
        'connection-fault': () => plainWords(labels('stateError')),
        'connection-status': ({ detail }) => statusWords(detail, labels),
        'connection-script': (entry) =>
            plainWords(labels(entry.detail.error === undefined ? 'script' : 'stateError')),
    };
}

/** `written` is the event a frame names inside its own payload, read by whoever draws it. */
export function entryWords(
    entry: ActivityEntry,
    labels: Labels,
    language: string,
    written?: string,
): EntryWords {
    return pickByKind(wordsOfKind({ labels, language, written }), entry);
}
