import type { Connection, MqttOptions } from '@mandor/schema';

import type { InteropServer } from '../ir/interop-document.js';

const BINDING_VERSION = '0.2.0';

function lastWillOf({ will }: MqttOptions): Record<string, unknown> | undefined {
    if (will === undefined) {
        return undefined;
    }

    const { topic, payload, qos, retain } = will;

    return {
        topic,
        message: payload,
        ...(qos === undefined ? {} : { qos }),
        ...(retain === undefined ? {} : { retain }),
    };
}

/** What the CONNECT says, under the names of the `mqtt` binding of a server. */
function bindingOf(options: MqttOptions): Record<string, unknown> {
    const { maximumMessageSizeKiB: size } = options;
    const said = {
        clientId: options.clientId === '' ? undefined : options.clientId,
        cleanSession: options.cleanStart,
        keepAlive: options.keepaliveSeconds,
        sessionExpiryInterval: options.sessionExpirySeconds,
        maximumPacketSize: size === undefined ? undefined : size * 1024,
        lastWill: lastWillOf(options),
    };

    return Object.fromEntries(Object.entries(said).filter(([, value]) => value !== undefined));
}

/**
 * What an MQTT server of a document says of its connection in the words of the format, for whoever
 * reads it with another program: the protocol version and the binding.
 */
export function mqttServerOf({
    transport,
    mqtt = {},
}: Pick<Connection, 'transport' | 'mqtt'>): Pick<InteropServer, 'extras' | 'protocolVersion'> {
    if (transport !== 'mqtt') {
        return { extras: {} };
    }

    const binding = bindingOf(mqtt);
    const extras =
        Object.keys(binding).length === 0
            ? {}
            : { bindings: { mqtt: { ...binding, bindingVersion: BINDING_VERSION } } };

    return { protocolVersion: mqtt.version ?? '5', extras };
}
