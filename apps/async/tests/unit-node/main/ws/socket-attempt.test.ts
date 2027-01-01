import { describe, expect, it } from 'vitest';

import { GraphqlPayloadError } from '@mandor/graphql';
import type { Empty, ErrorCode, Result } from '@mandor/ipc';
import {
    MqttUnsendableError,
    SubscriptionError,
    OperationError,
    SocketIoReservedEventError,
    SocketOpenError,
    SocketUrlError,
    UnsendableValueError,
} from '@mandor/transport-async';

import { socketAttempt } from '../../../../src/main/ws/socket-attempt.js';

/** What the window is told when what it asked of a socket throws this. */
function toldOf(thrown: Error): Promise<Result<Empty>> {
    return socketAttempt('ws-open-failed', () => Promise.reject(thrown));
}

describe('what a GraphQL payload that cannot be built is told as', () => {
    it.each<[GraphqlPayloadError['reason'], ErrorCode]>([
        ['variables', 'graphql-variables-invalid'],
        ['syntax', 'graphql-query-syntax'],
        ['subscription', 'graphql-subscription-over-http'],
    ])('tells %s as %s and keeps the detail for the log', async (reason, code) => {
        await expect(toldOf(new GraphqlPayloadError(reason, 'line 1, column 8'))).resolves.toEqual({
            ok: false,
            error: { code, message: 'line 1, column 8' },
        });
    });
});

describe('what an operation that got no answer is told as', () => {
    it.each<[OperationError['reason'], ErrorCode]>([
        ['connection-not-graphql', 'graphql-connection-not-graphql'],
        ['connection-lost', 'ws-connection-lost'],
        ['rejected', 'graphql-operation-rejected'],
        ['stopped', 'ws-send-failed'],
        ['timeout', 'request-timeout'],
    ])('tells %s as %s', async (reason, code) => {
        await expect(toldOf(new OperationError(reason))).resolves.toEqual({
            ok: false,
            error: { code, message: `operation failed: ${reason}` },
        });
    });
});

describe('what an address no socket may dial is told as', () => {
    it('tells the schemes the connection type takes and keeps the reason for the log', async () => {
        await expect(
            toldOf(new SocketUrlError('scheme', 'refused the scheme file: for websocket')),
        ).resolves.toEqual({
            ok: false,
            error: { code: 'ws-url-scheme', message: 'refused the scheme file: for websocket' },
        });
    });

    /** A variable resolved to something that is no url: its scheme is not what is wrong. */
    it('tells an address that does not read as a url to be fixed, not its scheme', async () => {
        await expect(
            toldOf(new SocketUrlError('unparsable', 'refused a websocket URL that does not parse')),
        ).resolves.toMatchObject({ ok: false, error: { code: 'ws-url-invalid' } });
    });
});

describe('what an answer of another protocol is told as', () => {
    it.each<['mqtt' | 'socketio', ErrorCode]>([
        ['mqtt', 'mqtt-open-foreign'],
        ['socketio', 'ws-open-not-socketio'],
    ])('names what a %s connection expected', async (transport, code) => {
        const thrown = new SocketOpenError('foreign', new Error('other words'));

        await expect(
            socketAttempt('ws-open-failed', () => Promise.reject(thrown), transport),
        ).resolves.toMatchObject({ ok: false, error: { code } });
    });
});

describe('what a failure nobody names is told as', () => {
    it('gives it the code of the attempt', async () => {
        await expect(toldOf(new Error('who knows'))).resolves.toMatchObject({
            ok: false,
            error: { code: 'ws-open-failed' },
        });
    });
});

describe('what carries something the person has to read', () => {
    it('hands over what the server answered, beside the code of the reason', async () => {
        const cause = Object.assign(new Error('Unexpected server response: 401'), {
            answer: 'HTTP 401 Unauthorized',
        });

        await expect(toldOf(new SocketOpenError('rejected', cause))).resolves.toMatchObject({
            ok: false,
            error: { code: 'ws-open-rejected', answer: 'HTTP 401 Unauthorized' },
        });
    });

    it.each<[Error, ErrorCode, string]>([
        [new UnsendableValueError('subprotocol', '"a b"'), 'ws-subprotocol-invalid', '"a b"'],
        [new UnsendableValueError('header', 'X-A: "€"'), 'ws-header-invalid', 'X-A: "€"'],
        [new SocketIoReservedEventError('connect'), 'ws-event-reserved', 'connect'],
    ])('names what was refused: %s', async (thrown, code, answer) => {
        await expect(toldOf(thrown)).resolves.toMatchObject({
            ok: false,
            error: { code, answer },
        });
    });

    it.each<[MqttUnsendableError | SubscriptionError, ErrorCode]>([
        [
            new MqttUnsendableError('password-without-username', 'x'),
            'mqtt-password-without-username',
        ],
        [new MqttUnsendableError('packet-size', 'x'), 'mqtt-packet-size'],
        [new SubscriptionError('invalid', 'x'), 'mqtt-subscription-invalid'],
    ])('tells what MQTT does not take: %s', async (thrown, code) => {
        await expect(toldOf(thrown)).resolves.toMatchObject({ ok: false, error: { code } });
    });
});
