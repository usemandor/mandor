import type { WsClientState } from '../../src/client/ws-client-state.js';
import type { WsMessage } from '../../src/client/ws-message.js';
import { StompClient } from '../../src/stomp/stomp-client.js';
import type { StompClientOptions } from '../../src/stomp/stomp-client-options.js';
import { waitFor } from './wait-for.js';

/** A client and everything it reported, in the order it did. */
export function watchStomp(url: string, options: StompClientOptions = {}) {
    const states: WsClientState[] = [];
    const messages: WsMessage[] = [];
    const errors: Error[] = [];
    const closes: { code: number; reason: string }[] = [];
    const client = new StompClient(
        url,
        {
            onState: (state) => states.push(state),
            onMessage: (message) => messages.push(message),
            onError: (error) => errors.push(error),
            onClose: (code, reason) => closes.push({ code, reason }),
        },
        options,
    );

    async function reaches(state: WsClientState): Promise<void> {
        await waitFor(() => {
            if (client.state !== state) {
                throw new Error(`state is ${client.state}, not ${state}`);
            }
        });
    }

    async function closed(): Promise<void> {
        await waitFor(() => {
            if (closes.length === 0) {
                throw new Error('no close yet');
            }
        });
    }

    return { client, states, messages, errors, closes, reaches, closed };
}
