import type { Resumption } from '../../src/client/async-client.js';
import type { WsClientOptions } from '../../src/client/dial-options-of.js';
import type { WsClientState } from '../../src/client/ws-client-state.js';
import type { WsMessage } from '../../src/client/ws-message.js';
import { SseClient } from '../../src/sse/sse-client.js';

export type SseWatch = {
    client: SseClient;
    states: WsClientState[];
    messages: WsMessage[];
    errors: Error[];
    closes: number[];
};

/** An event stream client whose every callback is kept, for tests to wait on. */
export function watchSse(
    url: string,
    options: WsClientOptions = {},
    resumption?: Resumption,
): SseWatch {
    const states: WsClientState[] = [];
    const messages: WsMessage[] = [];
    const errors: Error[] = [];
    const closes: number[] = [];
    const client = new SseClient(
        url,
        {
            onState: (state) => {
                states.push(state);
            },
            onMessage: (message) => {
                messages.push(message);
            },
            onClose: (code) => {
                closes.push(code);
            },
            onError: (error) => {
                errors.push(error);
            },
        },
        options,
        resumption,
    );

    return { client, states, messages, errors, closes };
}
