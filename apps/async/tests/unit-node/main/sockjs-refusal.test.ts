import { failure, success, type WsOpenRequest, wsOpenRequestSchema } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { sockJsRefusal } from '../../../src/main/ws/sockjs-refusal.js';

function request(url: string, transport: 'stomp' | 'websocket'): WsOpenRequest {
    return wsOpenRequestSchema.parse({
        connectionId: 'queue',
        workspaceId: 'events',
        environmentId: null,
        transport,
        template: { url },
    });
}

function refused(answer: string) {
    return failure('ws-open-rejected', 'Unexpected server response', answer);
}

const WELCOME = 'HTTP 200 OK\n\nWelcome to SockJS!';

describe('a SockJS endpoint dialled as a WebSocket (sockJsRefusal)', () => {
    it('is told apart by its welcome, whatever the type of the connection', () => {
        const result = sockJsRefusal(request('ws://a/ws', 'websocket'), refused(WELCOME));

        expect(result).toMatchObject({ error: { code: 'ws-open-sockjs', answer: WELCOME } });
    });

    it('is told apart by what Spring answers to what is no upgrade', () => {
        const answer = 'HTTP 400 Bad Request\n\nCan "Upgrade" only to "WebSocket".';

        expect(sockJsRefusal(request('ws://a/ws', 'stomp'), refused(answer))).toMatchObject({
            error: { code: 'ws-open-sockjs' },
        });
    });

    it('is not claimed of a 400 that says nothing of SockJS', () => {
        const answer = 'HTTP 400 Bad Request';

        expect(sockJsRefusal(request('ws://a/ws', 'stomp'), refused(answer))).toEqual(
            refused(answer),
        );
    });

    it('is not said of the address that already is the direct one, nor of other results', () => {
        const direct = request('ws://a/ws/websocket', 'stomp');
        const other = failure('ws-open-timeout', 'timeout');

        expect(sockJsRefusal(direct, refused(WELCOME))).toEqual(refused(WELCOME));
        expect(sockJsRefusal(request('ws://a/ws', 'stomp'), other)).toBe(other);
        expect(sockJsRefusal(direct, success({}))).toEqual(success({}));
    });
});
