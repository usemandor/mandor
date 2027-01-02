/** The reasons of `SocketFailureReason` a broker line can end with, which holds them to it. */
type MqttFailureReason =
    'rejected' | 'mqtt-version' | 'too-large' | 'foreign' | 'protocol' | 'unanswered';

/** Why an MQTT connection ended. `answer` is what the broker itself said, when it said it. */
export class MqttError extends Error {
    constructor(
        readonly reason: MqttFailureReason,
        message: string,
        readonly answer?: string,
    ) {
        super(message);
        this.name = 'MqttError';
    }
}
