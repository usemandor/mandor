import type { AskedLine } from '../client/line-check.js';

/** What of a session a check uses: to send a PINGREQ, hear a packet and count the bytes. */
type AskedSession = {
    client: {
        once(event: 'packetreceive', listener: () => void): unknown;
        sendPing(): void;
    };
    line: { readonly received: number };
};

/** An MQTT connection as a check asks it: a PINGREQ, which any packet of the broker answers. */
export function mqttAskedLine({ client, line }: AskedSession): AskedLine {
    return {
        ping: (answered) => {
            client.once('packetreceive', answered);
            client.sendPing();
        },
        received: () => line.received,
    };
}
