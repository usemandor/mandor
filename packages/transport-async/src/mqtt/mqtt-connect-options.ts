import type { IClientOptions } from 'mqtt';

import type { MqttSettings, MqttVersion } from './mqtt-settings.js';
import { MqttUnsendableError } from './mqtt-unsendable-error.js';

const PROTOCOLS: Record<MqttVersion, 4 | 5> = { '3.1.1': 4, '5': 5 };
const DEFAULT_KEEPALIVE_SECONDS = 60;
/** The largest number the two bytes of a keepalive hold. */
const MOST_KEEPALIVE_SECONDS = 65_535;
/** A publish topic names one place: it takes no wildcard. */
const NO_TOPIC = /^$|[#+\0]/u;

type Rule = [
    MqttUnsendableError['reason'],
    string,
    (settings: MqttSettings, version: MqttVersion) => boolean,
];

/** What the protocol does not let a CONNECT say, each with the words of its refusal. */
const RULES: readonly Rule[] = [
    [
        'password-without-username',
        'MQTT 3.1.1 takes a password only beside a user name',
        ({ username, password }, version) =>
            version === '3.1.1' && hasNone(username) && !hasNone(password),
    ],
    [
        'client-id-required',
        'a session that is kept needs a client id of its own',
        ({ clientId, cleanSession }) => cleanSession === false && hasNone(clientId),
    ],
    [
        'keepalive',
        'the keepalive is a whole number of seconds from 0 to 65535',
        ({ keepaliveSeconds = DEFAULT_KEEPALIVE_SECONDS }) =>
            !Number.isInteger(keepaliveSeconds) ||
            keepaliveSeconds < 0 ||
            keepaliveSeconds > MOST_KEEPALIVE_SECONDS,
    ],
    [
        'will-topic',
        'the topic of the last will names one place, without wildcards',
        ({ will }) => will !== undefined && NO_TOPIC.test(will.topic),
    ],
];

function hasNone(value: string | undefined): boolean {
    return value === undefined || value === '';
}

export function versionOf(settings: MqttSettings): MqttVersion {
    return settings.version ?? '5';
}

/** Refuses, before anything is dialed, what no CONNECT can say. */
export function assertMqttSettings(settings: MqttSettings): void {
    const version = versionOf(settings);
    const broken = RULES.find(([, , breaks]) => breaks(settings, version));

    if (broken !== undefined) {
        throw new MqttUnsendableError(broken[0], broken[1]);
    }
}

/** Whether the CONNECT carries a password the library cannot write by itself. */
export function passwordAlone({ username, password }: MqttSettings): boolean {
    return hasNone(username) && !hasNone(password);
}

function userPropertiesOf(
    pairs: readonly (readonly [string, string])[],
): Record<string, string | string[]> {
    const held = new Map<string, string[]>();

    for (const [name, value] of pairs) {
        held.set(name, [...(held.get(name) ?? []), value]);
    }

    return Object.fromEntries(held);
}

function connectProperties(settings: MqttSettings): IClientOptions {
    const { sessionExpirySeconds, userProperties } = settings;

    if (versionOf(settings) !== '5') {
        return {};
    }

    return {
        properties: {
            ...(sessionExpirySeconds === undefined
                ? {}
                : { sessionExpiryInterval: sessionExpirySeconds }),
            ...(userProperties === undefined || userProperties.length === 0
                ? {}
                : { userProperties: userPropertiesOf(userProperties) }),
        },
    };
}

function willOf(settings: MqttSettings): IClientOptions {
    const { will } = settings;

    if (will === undefined) {
        return {};
    }

    const { topic, message, qos = 0, retain = false, delaySeconds } = will;
    const delayed =
        versionOf(settings) === '5' && delaySeconds !== undefined
            ? { properties: { willDelayInterval: delaySeconds } }
            : {};

    return { will: { topic, payload: Buffer.from(message), qos, retain, ...delayed } };
}

function credentialsOf(settings: MqttSettings): IClientOptions {
    const { username = '', password = '' } = settings;

    return {
        // An empty name beside a password is dropped from the packet before it leaves.
        ...(username === '' && password === '' ? {} : { username }),
        ...(password === '' ? {} : { password }),
    };
}

/**
 * What the library is handed. Nothing of its own queues or retries: the manager decides when to
 * dial again, and nothing is held to be sent later without saying so.
 */
export function connectOptionsOf(settings: MqttSettings, waitMs: number): IClientOptions {
    const { clientId = '', cleanSession = true } = settings;

    return {
        protocolVersion: PROTOCOLS[versionOf(settings)],
        clientId,
        clean: cleanSession,
        keepalive: settings.keepaliveSeconds ?? DEFAULT_KEEPALIVE_SECONDS,
        // A beat of its own: traffic going out must not push back the proof that answers come in.
        reschedulePings: false,
        reconnectPeriod: 0,
        queueQoSZero: false,
        resubscribe: false,
        manualConnect: true,
        // The wait is the client's own; the library's only has to outlast it.
        connectTimeout: waitMs + 60_000,
        ...credentialsOf(settings),
        ...willOf(settings),
        ...connectProperties(settings),
    };
}
