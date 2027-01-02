import type { MqttClient as Library } from 'mqtt';

import type { MqttLine } from './mqtt-line.js';

type Beating = Pick<Library, 'sendPing' | 'onKeepaliveTimeout' | 'reschedulePing'>;

/**
 * Lets the beat run out only on a line that brought nothing since its ping. The library waits
 * for the PINGRESP itself, which queues behind whatever the broker is sending: one long message
 * over a slow line would cut a connection that is plainly alive.
 */
export function beatOnSilence(client: Beating, line: Pick<MqttLine, 'received'>): void {
    const ping = client.sendPing.bind(client);
    const expire = client.onKeepaliveTimeout.bind(client);
    let asked = line.received;

    client.sendPing = () => {
        asked = line.received;
        ping();
    };

    client.onKeepaliveTimeout = () => {
        if (line.received === asked) {
            expire();

            return;
        }

        client.reschedulePing(true);
    };
}
