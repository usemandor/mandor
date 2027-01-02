import type { BrokerMessageFields } from '../client/message-delivery.js';

/**
 * The name MQTT gives each code of an answer, as the specification words it. Codes 1 to 5 are
 * those of a 3.1.1 CONNACK.
 */
const REASONS: Readonly<Record<number, string>> = {
    // Only a DISCONNECT says it: 0 in a CONNACK or an acknowledgement is a plain yes, never named.
    0: 'Normal disconnection',
    1: 'Unacceptable protocol version',
    2: 'Identifier rejected',
    3: 'Server unavailable',
    4: 'Bad user name or password',
    5: 'Not authorized',
    16: 'No matching subscribers',
    17: 'No subscription existed',
    128: 'Unspecified error',
    129: 'Malformed packet',
    130: 'Protocol error',
    131: 'Implementation specific error',
    132: 'Unsupported protocol version',
    133: 'Client identifier not valid',
    134: 'Bad user name or password',
    135: 'Not authorized',
    136: 'Server unavailable',
    137: 'Server busy',
    138: 'Banned',
    139: 'Server shutting down',
    140: 'Bad authentication method',
    141: 'Keep alive timeout',
    142: 'Session taken over',
    143: 'Topic filter invalid',
    144: 'Topic name invalid',
    145: 'Packet identifier in use',
    146: 'Packet identifier not found',
    147: 'Receive maximum exceeded',
    148: 'Topic alias invalid',
    149: 'Packet too large',
    150: 'Message rate too high',
    151: 'Quota exceeded',
    152: 'Administrative action',
    153: 'Payload format invalid',
    154: 'Retain not supported',
    155: 'QoS not supported',
    156: 'Use another server',
    157: 'Server moved',
    158: 'Shared subscriptions not supported',
    159: 'Connection rate exceeded',
    160: 'Maximum connect time',
    161: 'Subscription identifiers not supported',
    162: 'Wildcard subscriptions not supported',
};

/** The name of the code, followed by what the broker added in its own words. */
export function reasonWordsOf(code: number, said?: string): string {
    const name = REASONS[code] ?? `Reason ${String(code)}`;

    return said === undefined || said === '' ? name : `${name}: ${said}`;
}

/** What the answer to a publish adds to its record: nothing when it is a plain yes. */
export function brokerAnswerOf(code: number, said: string | undefined): BrokerMessageFields {
    if (code === 0) {
        return {};
    }

    return {
        reasonCode: code,
        reason: reasonWordsOf(code, said),
        ...(code >= 0x80 ? { refused: true } : {}),
    };
}
