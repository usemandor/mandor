import { PassThrough } from 'node:stream';

import { MqttClient } from 'mqtt';

import { MqttLine } from '../../src/mqtt/mqtt-line.js';
import type { MqttSession } from '../../src/mqtt/mqtt-session.js';

/** A session that never met a broker, holding whatever the broker is said to have told it. */
export function sessionSaying(
    serverProperties: MqttSession['client']['serverProperties'],
    version5 = true,
): MqttSession {
    const line = new MqttLine(new PassThrough(), { cap: 1_000, onFailure: () => undefined });
    const client = new MqttClient(() => line, { manualConnect: true, queueQoSZero: false });

    // The library writes it when a CONNACK arrives; here the test says what arrived.
    if (serverProperties !== undefined) {
        Object.assign(client, { _serverProperties: serverProperties });
    }

    return { client, line, version5 };
}
