import type { WsClientOptions } from '../client/dial-options-of.js';
import type { MqttSessionMemory } from './mqtt-session-memory.js';
import type { MqttSettings } from './mqtt-settings.js';

export type MqttClientOptions = WsClientOptions & {
    mqtt?: MqttSettings | undefined;
    /** How long a SUBACK or an UNSUBACK is waited for. Absent is the wait of the handshake. */
    answerTimeoutMs?: number | undefined;
    /** That of the client this one takes over from; absent starts a new one. */
    memory?: MqttSessionMemory | undefined;
};
