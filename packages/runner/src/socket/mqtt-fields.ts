import type { WsOpenRequest } from '@mandor/ipc';
import type { ConnectionTransport, MqttOptions } from '@mandor/schema';
import type { AuthParts } from '@mandor/vars';

import type { SocketMqtt, SocketOpenRequest } from './socket-requests.js';

type Resolve = (text: string) => string;

/** Names and values of the rows that travel, in the order they are written. */
export function userPropertiesOf(
    lines: MqttOptions['userProperties'],
    resolve: Resolve,
): [string, string][] {
    return (lines ?? [])
        .filter((line) => line.enabled && line.key !== '')
        .map((line) => [resolve(line.key), resolve(line.value)]);
}

/** A will with no topic is a form left half filled: nothing is published for it. */
function willOf(will: MqttOptions['will'], resolve: Resolve): SocketMqtt['will'] {
    if (will === undefined || will.topic === '') {
        return undefined;
    }

    const { topic, payload, ...delivery } = will;

    return { topic: resolve(topic), message: resolve(payload), ...delivery };
}

/** What the file writes and the broker takes as it is. */
function plainOf(options: MqttOptions): SocketMqtt {
    const { version, cleanStart, sessionExpirySeconds, keepaliveSeconds, alpn } = options;

    return {
        ...(version === undefined ? {} : { version }),
        ...(cleanStart === undefined ? {} : { cleanSession: cleanStart }),
        ...(sessionExpirySeconds === undefined ? {} : { sessionExpirySeconds }),
        ...(keepaliveSeconds === undefined ? {} : { keepaliveSeconds }),
        ...(alpn === undefined || alpn.length === 0 ? {} : { alpn }),
    };
}

/** What the file writes as templates, and the pair of a Basic auth: the credentials of a broker. */
function resolvedOf(options: MqttOptions, pair: AuthParts['pair'], resolve: Resolve): SocketMqtt {
    const clientId = resolve(options.clientId ?? '');
    const will = willOf(options.will, resolve);
    const userProperties = userPropertiesOf(options.userProperties, resolve);
    const { username = '', password = '' } = pair ?? {};

    return {
        ...(clientId === '' ? {} : { clientId }),
        ...(username === '' ? {} : { username }),
        ...(password === '' ? {} : { password }),
        ...(will === undefined ? {} : { will }),
        ...(userProperties.length === 0 ? {} : { userProperties }),
    };
}

/**
 * The MQTT dial flattened for the port. Only an MQTT connection has one, so a group left on a
 * connection of another transport dials nothing.
 */
export function mqttFieldsOf(
    input: Pick<WsOpenRequest, 'mqtt' | 'transport'>,
    pair: AuthParts['pair'],
    resolve: Resolve,
): Partial<SocketOpenRequest> {
    if (input.transport !== 'mqtt') {
        return {};
    }

    const options = input.mqtt ?? {};

    return { mqtt: { ...plainOf(options), ...resolvedOf(options, pair, resolve) } };
}

/**
 * The header lines of the auth that a handshake carries. A broker takes the pair of Basic in
 * fields of its own, so no header repeats it.
 */
export function handshakeHeaderLinesOf(
    transport: ConnectionTransport,
    { headers, pair }: Pick<AuthParts, 'headers' | 'pair'>,
): AuthParts['headers'] {
    return transport === 'mqtt' && pair !== undefined ? [] : headers;
}
