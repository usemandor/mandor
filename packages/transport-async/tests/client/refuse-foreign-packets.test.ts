import { describe, expect, it } from 'vitest';

import { refuseForeignPackets } from '../../src/client/refuse-foreign-packets.js';
import { HANDSHAKE } from '../support/raw-engine-server.js';

type Packet = { type: string; data?: unknown };

/** What the library would act on after an engine said this packet. */
function heard(type: string, data: unknown): Packet {
    const packet: Packet = { type, data };

    refuseForeignPackets({
        on: (_event, listener: (...args: never[]) => void) => {
            (listener as (said: Packet) => void)(packet);
        },
    });

    return packet;
}

describe('refusing the packets the library throws on', () => {
    it.each([
        ['open', HANDSHAKE.slice(1)],
        ['message', '0{"sid":"s"}'],
        ['message', '4{"message":"Not authorized"}'],
        ['message', '4"Not authorized"'],
        ['message', '4/chat,{"message":"Not authorized"}'],
        ['message', '2["news",1]'],
        ['message', Buffer.from('4')],
        ['ping', undefined],
    ])('leaves a %s packet of the protocol as it came: %s', (type, data) => {
        expect(heard(type, data)).toEqual({ type, data });
    });

    it.each([
        ['open', 'zzz'],
        ['open', '{"sid":"a"}'],
        ['open', 'null'],
        ['message', '4'],
        ['message', '4/chat'],
        ['message', '4/chat,12'],
        ['message', '2'],
        ['message', '2/chat,7'],
        ['message', '51-'],
    ])('turns a %s packet that is not it into an unreadable one: %s', (type, data) => {
        expect(heard(type, data)).toEqual({ type: 'error', data: 'parser error' });
    });
});
