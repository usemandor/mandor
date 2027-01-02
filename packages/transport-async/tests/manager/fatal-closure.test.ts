import { CloseCode } from 'graphql-ws/client';
import { describe, expect, it } from 'vitest';

import { isFarewell, isFatalClosure } from '../../src/manager/fatal-closure.js';

/** The close that ends a socket, as the server said it. */
function closing(code: number): { code: number; reason: string } {
    return { code, reason: '' };
}

describe('which closes end the tries to come back (isFatalClosure)', () => {
    it('ends them on a GraphQL connection refused or answered wrong by the protocol', () => {
        expect(isFatalClosure('graphql', closing(CloseCode.Unauthorized))).toBe(true);
        expect(isFatalClosure('graphql', closing(CloseCode.BadRequest))).toBe(true);
    });

    it('lets a GraphQL connection try again when the server only went away', () => {
        expect(isFatalClosure('graphql', closing(1001))).toBe(false);
        expect(isFatalClosure('graphql', closing(1006))).toBe(false);
    });

    it('ends them on an event stream only for an event past the limit', () => {
        expect(isFatalClosure('sse', closing(1009))).toBe(true);
        expect(isFatalClosure('sse', closing(1006))).toBe(false);
        expect(isFatalClosure('sse', closing(503))).toBe(false);
    });

    it('lets a WebSocket and a Socket.IO connection try again whatever the code was', () => {
        expect(isFatalClosure('websocket', closing(CloseCode.Unauthorized))).toBe(false);
        expect(isFatalClosure('socketio', closing(CloseCode.BadRequest))).toBe(false);
    });
});

describe('which closes of a broker end the tries to come back', () => {
    it('ends them on refused credentials and on a client id taken over', () => {
        expect(isFatalClosure('mqtt', closing(134))).toBe(true);
        expect(isFatalClosure('mqtt', closing(142))).toBe(true);
        expect(isFatalClosure('mqtt', closing(136))).toBe(false);
        expect(isFarewell('mqtt', closing(204))).toBe(false);
    });
});

describe('the closes of a STOMP connection', () => {
    it('ends the tries on refused credentials alone, and takes none for a farewell', () => {
        expect(isFatalClosure('stomp', closing(4401))).toBe(true);
        expect(isFatalClosure('stomp', closing(1006))).toBe(false);
        expect(isFarewell('stomp', closing(1000))).toBe(false);
    });
});

describe('which closes ask for no new attempt (isFarewell)', () => {
    it('takes the answer of no content of an event stream as one', () => {
        expect(isFarewell('sse', closing(204))).toBe(true);
        expect(isFarewell('sse', closing(200))).toBe(false);
    });

    it('takes a Socket.IO server disconnecting its client as one', () => {
        expect(isFarewell('socketio', closing(1000))).toBe(true);
        expect(isFarewell('socketio', closing(1006))).toBe(false);
    });

    it('takes none from a socket', () => {
        expect(isFarewell('websocket', closing(204))).toBe(false);
        expect(isFarewell('socketio', closing(204))).toBe(false);
        expect(isFarewell('graphql', closing(204))).toBe(false);
    });
});
