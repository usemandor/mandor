import type { Packet } from 'mqtt-packet';

import type { BrokerNotice } from '../../src/client/message-delivery.js';
import type { WsClientState } from '../../src/client/ws-client-state.js';
import type { WsMessage } from '../../src/client/ws-message.js';
import { MqttClient } from '../../src/mqtt/mqtt-client.js';
import type { MqttClientOptions } from '../../src/mqtt/mqtt-client-options.js';
import type { BrokerPeer } from './mqtt-broker.js';
import { waitFor } from './wait-for.js';

export type MqttWatch = {
    client: MqttClient;
    states: WsClientState[];
    messages: WsMessage[];
    notices: BrokerNotice[];
    errors: Error[];
    /** States and messages in the order they were said, to see which came first. */
    said: string[];
    opened: Promise<void>;
    closed: Promise<{ code: number; reason: string }>;
};

/** Wires the callbacks so the test awaits events instead of polling the clock. */
export function watchMqtt(url: string, options: MqttClientOptions = {}): MqttWatch {
    const states: WsClientState[] = [];
    const messages: WsMessage[] = [];
    const notices: BrokerNotice[] = [];
    const errors: Error[] = [];
    const said: string[] = [];
    let open!: () => void;
    let close!: (code: number, reason: string) => void;
    const opened = new Promise<void>((resolve) => {
        open = resolve;
    });
    const closed = new Promise<{ code: number; reason: string }>((resolve) => {
        close = (code, reason) => {
            resolve({ code, reason });
        };
    });

    const client = new MqttClient(
        url,
        {
            onState: (state) => {
                states.push(state);
                said.push(state);

                if (state === 'open') {
                    open();
                }
            },
            onMessage: (message) => {
                messages.push(message);
                said.push('message');
            },
            onNotice: (notice) => {
                notices.push(notice);
            },
            onClose: (code, reason) => {
                close(code, reason);
            },
            onError: (error) => {
                errors.push(error);
            },
        },
        options,
    );

    return { client, states, messages, notices, errors, said, opened, closed };
}

/** The packet of a kind the peer received, once it arrives; `nth` counts from the first. */
export async function packetOf<Cmd extends Packet['cmd']>(
    peer: () => BrokerPeer | undefined,
    cmd: Cmd,
    nth = 0,
): Promise<Extract<Packet, { cmd: Cmd }>> {
    let found: Packet | undefined;

    await waitFor(() => {
        found = peer()?.received.filter((packet) => packet.cmd === cmd)[nth];

        if (found === undefined) {
            throw new Error(`no ${cmd} arrived`);
        }
    });

    return found as Extract<Packet, { cmd: Cmd }>;
}
