import { SubscriptionError } from '../client/subscription-error.js';
import type { Subscription } from '../client/subscriptions-channel.js';
import { subscribeSize, unsubscribeSize } from './mqtt-packet-size.js';
import type { MqttSession } from './mqtt-session.js';
import type { MqttSubscriptionOptions } from './mqtt-settings.js';

const MOST_FILTER_BYTES = 65_535;
const MOST_IDENTIFIER = 268_435_455;
const SHARED = '$share/';
/** `$share/{name}/{filter}`: a name free of wildcards, and a filter behind it. */
const WHOLE_SHARE = /^\$share\/[^+#/]+\/./u;
const WILDCARD = /[#+]/u;
const OF_MQTT5 = ['noLocal', 'retainAsPublished', 'retainHandling', 'identifier'] as const;

/** `+` takes a whole level, and `#` a whole last one. */
function isFilter(filter: string): boolean {
    const levels = filter.split('/');

    return (
        filter !== '' &&
        !filter.includes('\0') &&
        Buffer.byteLength(filter) <= MOST_FILTER_BYTES &&
        levels.every(
            (level, at) =>
                !WILDCARD.test(level) ||
                level === '+' ||
                (level === '#' && at === levels.length - 1),
        )
    );
}

function isIdentifier(value: number | undefined): boolean {
    return (
        value === undefined || (Number.isInteger(value) && value > 0 && value <= MOST_IDENTIFIER)
    );
}

/** MQTT 5 names the parts of a shared subscription (4.8.2); 3.1.1 reads it as a plain filter. */
function isBrokenShare({ version5 }: MqttSession, filter: string): boolean {
    return version5 && filter.startsWith(SHARED) && !WHOLE_SHARE.test(filter);
}

type Rule = (session: MqttSession, filter: string, options: MqttSubscriptionOptions) => boolean;

/** What no broker takes. */
const INVALID: readonly Rule[] = [
    (_, filter) => !isFilter(filter),
    isBrokenShare,
    (_, __, { identifier }) => !isIdentifier(identifier),
    // The protocol forbids No Local on a shared subscription.
    (_, filter, { noLocal }) => noLocal === true && filter.startsWith(SHARED),
];

/** What this version, or this broker by its own word, does not take. */
const UNSUPPORTED: readonly Rule[] = [
    ({ version5 }, _, options) => !version5 && OF_MQTT5.some((name) => options[name] !== undefined),
    ({ client }, filter) =>
        client.serverProperties?.wildcardSubscriptionAvailable === false && WILDCARD.test(filter),
    ({ client }, filter) =>
        client.serverProperties?.sharedSubscriptionAvailable === false && filter.startsWith(SHARED),
    ({ client }, _, { identifier }) =>
        client.serverProperties?.subscriptionIdentifiersAvailable === false &&
        identifier !== undefined,
    ({ client, version5 }, filter, { identifier }) =>
        tooLarge(client, subscribeSize(filter, version5, identifier)),
];

function tooLarge({ serverProperties }: MqttSession['client'], size: number): boolean {
    const most = serverProperties?.maximumPacketSize;

    return most !== undefined && size > most;
}

export function assertSubscribable(session: MqttSession, subscription: Subscription): void {
    const { destination, mqtt = {} } = subscription;

    if (INVALID.some((breaks) => breaks(session, destination, mqtt))) {
        throw new SubscriptionError('invalid', 'the topic filter or its options are not valid');
    }

    if (UNSUPPORTED.some((breaks) => breaks(session, destination, mqtt))) {
        throw new SubscriptionError('unsupported', 'this connection does not take the filter');
    }
}

export function assertUnsubscribable(session: MqttSession, filter: string): void {
    const { client, version5 } = session;

    if (!isFilter(filter) || isBrokenShare(session, filter)) {
        throw new SubscriptionError('invalid', 'the topic filter is not valid');
    }

    if (tooLarge(client, unsubscribeSize(filter, version5))) {
        throw new SubscriptionError('unsupported', 'this connection does not take the filter');
    }
}
