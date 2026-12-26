import { describe, expect, it } from 'vitest';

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

describe('the scripts that run while a socket lives', () => {
    it('are settled once onConnect and every onMessage given so far have run', async () => {
        const sent: string[] = [];
        const events = newScriptEvents({
            scripts: approvedScripts(),
            opened: new Map([['echo', SOCKET]]),
            send: (request) => {
                sent.push(request.data);

                return Promise.resolve();
            },
            say: () => undefined,
        });
        const record = { connectionId: 'echo', at: 0, direction: 'in' as const, id: '1' };

        await events.settled('echo');
        events.connected('echo');
        events.arrived('echo', [
            { ...record, data: 'a' },
            { ...record, data: 'b' },
        ]);
        await events.settled('echo');

        expect(sent.toSorted()).toEqual(['hello', 're:a', 're:b']);
        events.dispose();
    });
});
