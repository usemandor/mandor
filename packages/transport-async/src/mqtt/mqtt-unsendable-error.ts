import type { MqttUnsendableReason } from './mqtt-unsendable-reason.js';

/** A setting or a message that MQTT, or this broker, does not take. Nothing of it was sent. */
export class MqttUnsendableError extends Error {
    constructor(
        readonly reason: MqttUnsendableReason,
        message: string,
    ) {
        super(message);
        this.name = 'MqttUnsendableError';
    }
}
