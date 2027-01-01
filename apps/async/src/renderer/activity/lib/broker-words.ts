import type { useMessages } from '@mandor/i18n';
import type { RecordedBrokerNotice, WsSubscriptionOutcome } from '@mandor/ipc';

import type { AckAnswer, ConnectionMessage, PublishConfirmation } from '../activity-entry.js';

type Labels = ReturnType<typeof useMessages<'connections'>>;

const CONFIRMATION_WORDS = {
    confirmed: 'publishConfirmed',
    refused: 'publishRefused',
    unknown: 'publishUnknown',
} as const satisfies Record<PublishConfirmation, string>;

/** What was done with a message, by whether a receipt says the broker took it. */
const ANSWER_WORDS = {
    acknowledged: { confirmed: 'factAcknowledged', sent: 'factAcknowledgedUnanswered' },
    rejected: { confirmed: 'factRejected', sent: 'factRejectedUnanswered' },
} as const satisfies Record<AckAnswer, Record<'confirmed' | 'sent', string>>;

const OUTCOME_WORDS = {
    refused: 'subscriptionRefused',
    subscribed: 'subscriptionGranted',
    unconfirmed: 'subscriptionUnconfirmed',
    unknown: 'subscriptionUnknown',
    unsubscribed: 'subscriptionEnded',
    'unsubscribe-refused': 'subscriptionEndRefused',
} as const satisfies Record<WsSubscriptionOutcome, string>;

/** The title of what a broker says of the connection, and what it adds to it. */
type NoticeWords<K> = {
    title: 'brokerAccepted' | 'brokerClosed';
    facts: (notice: Extract<RecordedBrokerNotice, { kind: K }>, labels: Labels) => string[];
};

const NOTICE_WORDS: { [K in RecordedBrokerNotice['kind']]: NoticeWords<K> } = {
    connected: {
        facts: ({ clientId, keepaliveSeconds, sessionPresent }, labels) => [
            ...(clientId === undefined ? [] : [labels('brokerClientId', { clientId })]),
            labels(sessionPresent ? 'sessionKept' : 'sessionNew'),
            labels('keepaliveFact', { seconds: keepaliveSeconds }),
        ],
        title: 'brokerAccepted',
    },
    disconnected: {
        facts: ({ reason, reasonCode }) => [`${reason} (${String(reasonCode)})`],
        title: 'brokerClosed',
    },
};

/** What a line says of something a broker told that is no message: its heading and its facts. */
export type NoteWords = { title: string; facts: string[] };

function noticeWords<K extends RecordedBrokerNotice['kind']>(
    notice: Extract<RecordedBrokerNotice, { kind: K }>,
    kind: K,
    labels: Labels,
): NoteWords {
    const { facts, title } = NOTICE_WORDS[kind];

    return { facts: facts(notice, labels), title: labels(title) };
}

/** What the broker said of a subscription or of the connection; nothing for a message. */
export function noteWordsOf(record: ConnectionMessage, labels: Labels): NoteWords | undefined {
    const { broker, qos, reason, resumed, subscription } = record;

    if (broker !== undefined) {
        return noticeWords(broker, broker.kind, labels);
    }

    if (subscription === undefined) {
        return undefined;
    }

    const facts = [
        ...(qos === undefined ? [] : [`QoS ${String(qos)}`]),
        ...(reason === undefined ? [] : [reason]),
        ...(resumed === true ? [labels('subscriptionResumed')] : []),
    ];

    return { facts, title: labels(OUTCOME_WORDS[subscription]) };
}

/** A receipt is the broker saying it took it, and the line says it in those words. */
function confirmedWord(confirmation: PublishConfirmation, receipt: boolean | undefined) {
    if (receipt === true && confirmation === 'confirmed') {
        return 'receiptConfirmed';
    }

    return CONFIRMATION_WORDS[confirmation];
}

function confirmationWords(record: ConnectionMessage, labels: Labels): string[] {
    const { confirmation, reason, receipt } = record;

    if (confirmation === undefined) {
        return [];
    }

    const said = labels(confirmedWord(confirmation, receipt));

    return [reason === undefined ? said : `${said}: ${reason}`];
}

function answerWords({ answered, answerConfirmed }: ConnectionMessage, labels: Labels): string[] {
    if (answered === undefined) {
        return [];
    }

    return [labels(ANSWER_WORDS[answered][answerConfirmed === true ? 'confirmed' : 'sent'])];
}

/** What a message of a broker says beside its payload; nothing for the other transports. */
export function brokerFactsOf(record: ConnectionMessage, labels: Labels): string[] {
    const { dup, qos, retain } = record;

    return [
        ...(qos === undefined ? [] : [`QoS ${String(qos)}`]),
        ...(retain === true ? [labels('factRetained')] : []),
        ...(dup === true ? [labels('factDuplicate')] : []),
        ...confirmationWords(record, labels),
        ...answerWords(record, labels),
    ];
}
