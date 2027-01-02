import { afterEach, describe, expect, it } from 'vitest';

import { GraphqlRefusedError } from '../../src/graphql/graphql-refused-error.js';
import type { OpenConnectionRequest } from '../../src/manager/connection-requests.js';
import { DEEP_JSON } from '../support/deep-json.js';
import { frameOf } from '../support/graphql-frame.js';
import { startScriptedServer, type ScriptedServer } from '../support/graphql-scripted-server.js';
import { watchManager, type ManagerWatch } from '../support/manager-watch.js';
import { waitFor } from '../support/wait-for.js';

let scripted: ScriptedServer | undefined;
let watched: ManagerWatch | undefined;

afterEach(async () => {
    watched?.manager.disposeAll();
    await scripted?.close();
    scripted = undefined;
    watched = undefined;
});

/** A server of the old protocol that answers the greeting with these frames, in order. */
async function greetingWith(...frames: object[]): Promise<ScriptedServer> {
    scripted = await startScriptedServer('graphql-ws', (socket) => {
        socket.on('message', (data: Buffer) => {
            if (frameOf(data.toString('utf8')).type === 'connection_init') {
                frames.forEach((frame) => {
                    socket.send(JSON.stringify(frame));
                });
            }
        });
    });

    return scripted;
}

/** The request of a connection whose greeting would wait far longer than the test does. */
function requestTo(url: string): OpenConnectionRequest {
    return { transport: 'graphql', connectionId: 'api', url, ackTimeoutMs: 60_000 };
}

describe('a greeting the old protocol turns down (connection_error)', () => {
    it.each([
        { payload: { message: 'Invalid token' }, words: 'Invalid token' },
        { payload: { code: 'FORBIDDEN' }, words: '{"code":"FORBIDDEN"}' },
        { payload: 'not allowed', words: 'not allowed' },
    ])('ends the open as rejected with the words of the server: $words', async (said) => {
        const server = await greetingWith({ type: 'connection_error', payload: said.payload });

        watched = watchManager();

        await expect(watched.manager.open(requestTo(server.url))).rejects.toMatchObject({
            name: 'SocketOpenError',
            reason: 'rejected',
            answer: said.words,
        });
        await waitFor(() => {
            expect(server.clients().size).toBe(0);
        });
        expect(watched.states.map((push) => push.state)).toEqual(['connecting', 'error', 'closed']);
    });

    it('says the words of a payload however deep it nests', () => {
        expect(new GraphqlRefusedError(JSON.parse(DEEP_JSON)).answer).toContain('{"1":{"1":');
    });

    it('says no words of a refusal that brought none', () => {
        expect(new GraphqlRefusedError(undefined)).toMatchObject({
            reason: 'rejected',
            answer: '',
        });
    });

    it('changes nothing once the server had acknowledged the greeting', async () => {
        const server = await greetingWith(
            { type: 'connection_ack' },
            { type: 'connection_error', payload: { message: 'late' } },
            { type: 'ka' },
        );

        watched = watchManager();
        await watched.manager.open(requestTo(server.url));

        const watch = watched;

        await waitFor(() => {
            expect(watch.records.map((record) => record.graphql?.message)).toContain('keepalive');
        });
        expect(watch.states.map((push) => push.state)).toEqual(['connecting', 'open']);
    });
});
