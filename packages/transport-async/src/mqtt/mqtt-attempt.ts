import { dialMqtt } from './mqtt-dial.js';
import { connectOptionsOf, passwordAlone, versionOf } from './mqtt-connect-options.js';
import { beatOnSilence } from './mqtt-keepalive.js';
import { MqttLine } from './mqtt-line.js';
import type { MqttSession } from './mqtt-session.js';
import { userPropertyTap } from './mqtt-user-properties.js';
import type { MqttClientOptions } from './mqtt-client-options.js';
import { withoutUserName } from './password-only-connect.js';

/** The cap of a published packet when the request names none. */
const DEFAULT_CAP = 100 * 1024 * 1024;

type Attempt = {
    url: URL;
    options: MqttClientOptions;
    waitMs: number;
    signal: AbortSignal;
    onFailure: (error: Error) => void;
};

/**
 * Dials the broker and readies the library over the line, with nothing said yet. Nothing is
 * answered when the attempt was given up meanwhile.
 */
export async function attemptSession(attempt: Attempt): Promise<MqttSession | undefined> {
    const { url, options, waitMs, signal, onFailure } = attempt;
    const { mqtt = {}, maximumPayloadBytes = DEFAULT_CAP } = options;
    // Loaded with the first connection that needs it: opening the app does not pay for it.
    const library = await import('mqtt');

    // A dial that starts after the abort would never hear of it.
    if (signal.aborted) {
        return undefined;
    }

    // From here the abort ends the dial, which rejects.
    const transport = await dialMqtt(url, { ...options, alpn: mqtt.alpn }, signal);
    const password = Buffer.byteLength(mqtt.password ?? '');
    const version5 = versionOf(mqtt) === '5';
    // Only MQTT 5 has properties, and only its PUBLISH has them where they are read.
    const pairs = version5 ? userPropertyTap() : undefined;
    const line = new MqttLine(transport, {
        cap: maximumPayloadBytes,
        onFailure,
        tap: pairs,
        rewriteConnect: passwordAlone(mqtt)
            ? (packet) => withoutUserName(packet, password)
            : undefined,
    });
    const client = new library.MqttClient(() => line, connectOptionsOf(mqtt, waitMs));

    beatOnSilence(client, line);
    pairs?.follow(client);

    return { client, line, version5 };
}
