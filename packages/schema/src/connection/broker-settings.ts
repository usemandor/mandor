import { type ConnectionDefaults, FACTORY_CONNECTION_DEFAULTS } from './connection-settings.js';
import type { Connection } from './connection.js';
import { fieldsOver } from './fields-over.js';
import { DEFAULT_MQTT_OPTIONS, type MqttOptions, type MqttVersionChoice } from './mqtt-options.js';
import {
    DEFAULT_STOMP_OPTIONS,
    type StompVersionChoice,
    type StompOptions,
} from './stomp-options.js';

/** The MQTT settings with every default filled; what is not set stays absent. */
export type ResolvedMqtt = {
    cleanStart: boolean;
    clientId: string;
    keepaliveSeconds: number;
    maximumMessageSizeKiB: number;
    sessionExpirySeconds: number;
    verifyCertificate: boolean;
    version: MqttVersionChoice;
} & Pick<MqttOptions, 'alpn' | 'userProperties' | 'will'>;

/** The STOMP settings with every default filled. */
export type ResolvedStomp = {
    heartbeatInMs: number;
    heartbeatOutMs: number;
    host: string;
    maximumMessageSizeKiB: number;
    verifyCertificate: boolean;
    version: StompVersionChoice;
} & Pick<StompOptions, 'connectHeaders'>;

/** The MQTT settings this connection dials with; its limits default to the websocket's. */
export function resolvedMqtt(
    connection: Pick<Connection, 'mqtt'>,
    defaults: ConnectionDefaults = FACTORY_CONNECTION_DEFAULTS,
): ResolvedMqtt {
    const { alpn, userProperties, will, ...saved } = connection.mqtt ?? {};

    const fallback: Omit<ResolvedMqtt, 'alpn' | 'userProperties' | 'will'> = {
        ...DEFAULT_MQTT_OPTIONS,
        maximumMessageSizeKiB: defaults.websocket.maximumMessageSizeKiB,
        verifyCertificate: defaults.websocket.verifyCertificate,
    };

    return {
        ...fieldsOver(saved, fallback),
        ...(alpn === undefined || alpn.length === 0 ? {} : { alpn }),
        ...(userProperties === undefined ? {} : { userProperties }),
        // A last will with no topic is a form left half filled: nothing is published for it.
        ...(will === undefined || will.topic === '' ? {} : { will }),
    };
}

/** The STOMP settings this connection dials with; its limits default to the websocket's. */
export function resolvedStomp(
    connection: Pick<Connection, 'stomp'>,
    defaults: ConnectionDefaults = FACTORY_CONNECTION_DEFAULTS,
): ResolvedStomp {
    const { connectHeaders, ...saved } = connection.stomp ?? {};
    const fallback: Omit<ResolvedStomp, 'connectHeaders'> = {
        ...DEFAULT_STOMP_OPTIONS,
        maximumMessageSizeKiB: defaults.websocket.maximumMessageSizeKiB,
        verifyCertificate: defaults.websocket.verifyCertificate,
    };

    return {
        ...fieldsOver(saved, fallback),
        ...(connectHeaders === undefined ? {} : { connectHeaders }),
    };
}
