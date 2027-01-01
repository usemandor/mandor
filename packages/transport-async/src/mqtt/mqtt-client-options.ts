import type { WsClientOptions } from '../client/dial-options-of.js';
import type { MqttSettings } from './mqtt-settings.js';

export type MqttClientOptions = WsClientOptions & {
    mqtt?: MqttSettings | undefined;
    /** How long a SUBACK or an UNSUBACK is waited for. Absent is the wait of the handshake. */
    answerTimeoutMs?: number | undefined;
};
