import { describe, expect, it } from 'vitest';

import type { EventNote } from '../../src/socket/event-note.js';
import type { OpenedSocket } from '../../src/socket/opened-socket.js';
import { newScriptEvents } from '../../src/socket/script-events.js';

import { approvedScripts } from '../support/approved-scripts.js';

// What a caller that sends after the scripts of a socket waits for, on the engine itself.

const SOCKET: OpenedSocket = {
    environmentId: null,
    transport: 'websocket',
    workspaceId: 'payments',
    scripts: {
        onConnect: { source: 'mandor.socket.send("hello");' },
        onMessage: { source: 'mandor.socket.send("re:" + mandor.message.text);' },
    },
    secretsOff: null,
    place: { root: 'nowhere', repo: 'local', readSecret: () => Promise.resolve(null) },
};

const RECORD = { connectionId: 'echo', at: 0, direction: 'in' as const, id: '1' };

function eventsOf(socket: OpenedSocket = SOCKET, scripts = approvedScripts()) {
    const sent: (string | Uint8Array)[] = [];
    const said: EventNote[] = [];
    const opened = new Map([['echo', socket]]);
    const events = newScriptEvents({
        scripts,
        opened,
        send: (request) => {
            sent.push(request.data);

            return Promise.resolve();
        },
        say: (note) => said.push(note),
        noteMs: 0,
    });

    return { events, opened, sent, said };
}

describe('the scripts that run while a socket lives', () => {
    it('are settled once onConnect and every onMessage given so far have run', async () => {
        const { events, sent } = eventsOf();

        await events.settled('echo');
        events.connected('echo');
        events.arrived('echo', [
            { ...RECORD, data: 'a' },
            { ...RECORD, direction: 'out', data: 'mine' },
            { ...RECORD, data: 'b' },
        ]);
        await events.settled('echo');

        expect(sent.toSorted()).toEqual(['hello', 're:a', 're:b']);
        events.dispose();
    });

    /** The close of a wait sits among what arrived, and a script would read it as a message. */
    it('hand onMessage only what the server sent, and not a wait that closed without answer', async () => {
        const { events, sent } = eventsOf();

        await events.settled('echo');
        events.arrived('echo', [
            { ...RECORD, data: '', replyTo: 'ack-1', timedOut: true },
            { ...RECORD, data: '', replyTo: 'ack-2', lost: true },
            { ...RECORD, data: 'a' },
        ]);
        await events.settled('echo');

        expect(sent).toEqual(['re:a']);
        events.dispose();
    });

    it('hand onMessage the messages of a gRPC call, not its metadata or its end', async () => {
        const { events, sent } = eventsOf();
        const call = { callId: 'c', method: 't.Echo/Unary' };

        await events.settled('echo');
        events.arrived('echo', [
            { ...RECORD, data: '[]', grpc: { ...call, frame: 'metadata' } },
            { ...RECORD, data: 'a', grpc: { ...call, frame: 'message' } },
            { ...RECORD, data: '', grpc: { ...call, frame: 'end' } },
        ]);
        await events.settled('echo');

        expect(sent).toEqual(['re:a']);
        events.dispose();
    });

    it('runs nothing for a socket that opened with no script, or with them off', async () => {
        const off = { source: 'mandor.socket.send("x");', enabled: false };
        const { events, sent, said } = eventsOf({
            ...SOCKET,
            scripts: { onConnect: off, onMessage: off },
        });

        events.connected('echo');
        events.arrived('echo', [{ ...RECORD, data: 'a' }]);
        events.connected('gone');
        events.arrived('gone', [{ ...RECORD, data: 'a' }]);
        await events.settled('echo');

        expect([sent, said]).toEqual([[], []]);
    });

    it('runs nothing where no script runs', async () => {
        const events = newScriptEvents({
            scripts: undefined,
            opened: new Map([['echo', SOCKET]]),
            send: () => Promise.reject(new Error('nothing is to be sent')),
            say: () => {
                throw new Error('nothing is to be said');
            },
        });

        events.connected('echo');
        events.arrived('echo', [{ ...RECORD, data: 'a' }]);

        await expect(events.settled('echo')).resolves.toBeUndefined();
        events.dispose();
    });

    it.each(['ended', 'dispose'] as const)(
        'cuts the onConnect in flight on %s, and says nothing of it',
        async (how) => {
            const { events, sent, said } = eventsOf();

            events.connected('echo');
            const settled = events.settled('echo');

            events[how]('echo');
            await settled;

            expect([sent, said]).toEqual([[], []]);
        },
    );

    it('keeps one onConnect of a socket that opened again while the first ran', async () => {
        const { events, sent, said } = eventsOf();

        events.connected('echo');
        events.connected('echo');
        await events.settled('echo');

        expect(sent).toEqual(['hello']);
        expect(said).toHaveLength(1);
        events.dispose();
    });

    it('sends nothing and runs no waiting frame once the socket is gone', async () => {
        const { events, opened, sent, said } = eventsOf();

        events.arrived('echo', [
            { ...RECORD, data: 'a' },
            { ...RECORD, data: 'b' },
        ]);
        opened.delete('echo');
        await events.settled('echo');

        expect(sent).toEqual([]);
        expect(said.map((note) => note.dropped)).toEqual([1]);
        events.dispose();
    });
});
