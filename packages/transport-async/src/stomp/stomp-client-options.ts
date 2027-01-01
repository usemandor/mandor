import type { WsClientOptions } from '../client/dial-options-of.js';
import type { StompGreeting } from './stomp-greeting.js';

export type StompClientOptions = WsClientOptions & {
    greeting?: StompGreeting | undefined;
    /** How long a receipt is waited for; the wait of the handshake when absent. */
    answerTimeoutMs?: number | undefined;
};
