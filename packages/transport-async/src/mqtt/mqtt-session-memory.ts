import { MqttPacketIds } from './mqtt-packet-ids.js';
import type { MqttSession } from './mqtt-session.js';

type Taken = MqttSession['client']['incomingStore'];

/**
 * What of an MQTT session outlives its line, for as long as the broker keeps that session: the
 * QoS 2 messages received and not yet released, each shown once when its PUBREL comes, and the
 * packet ids still in use.
 */
export class MqttSessionMemory {
    readonly ids = new MqttPacketIds();
    private taken: Taken | undefined;

    /** Hands it to the client of a line whose CONNECT the broker just accepted. */
    resume(client: MqttSession['client'], sessionPresent: boolean): void {
        if (!sessionPresent) {
            this.ids.forget();
            this.taken = undefined;
        }

        this.taken ??= client.incomingStore;
        client.incomingStore = this.taken;
        client.messageIdProvider = this.ids;
    }
}
