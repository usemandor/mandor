import { describe, expect, it } from 'vitest';

import {
    wsCallRequestSchema,
    wsCallSendRequestSchema,
    wsCallStartRequestSchema,
    wsGrpcContractRequestSchema,
} from '../../src/ws/ws-grpc-call.js';

const CALL = { connectionId: 'service', callId: '3f0e8a52-7c1f-4b0e-9a6c-2d6f1a9b0c11' };
const PLACE = { workspaceId: 'main', origin: null, itemPath: null };

describe('the requests of a gRPC call', () => {
    it('starts a call with a method, with or without a first message', () => {
        const start = { ...CALL, ...PLACE, method: 't.Echo/Chat' };

        expect(wsCallStartRequestSchema.safeParse(start).success).toBe(true);
        expect(wsCallStartRequestSchema.safeParse({ ...start, message: '{}' }).success).toBe(true);
        expect(wsCallStartRequestSchema.safeParse({ ...start, method: '' }).success).toBe(false);
    });

    it('takes no value of a variable from the window', () => {
        const send = { ...CALL, ...PLACE, message: '{"a":"{{token}}"}' };

        expect(wsCallSendRequestSchema.safeParse(send).success).toBe(true);
        expect(wsCallSendRequestSchema.safeParse({ ...send, variables: {} }).success).toBe(false);
    });

    it('names a live call by its connection and its id alone', () => {
        expect(wsCallRequestSchema.safeParse(CALL).success).toBe(true);
        expect(wsCallRequestSchema.safeParse({ ...CALL, callId: 'one' }).success).toBe(false);
    });

    it('asks for a contract of a definition, or of what the server describes', () => {
        const asked = { connectionId: 'service', workspaceId: 'main' };

        expect(wsGrpcContractRequestSchema.safeParse(asked).success).toBe(true);
        expect(
            wsGrpcContractRequestSchema.safeParse({ ...asked, definition: 'shop' }).success,
        ).toBe(true);
        expect(
            wsGrpcContractRequestSchema.safeParse({ ...asked, definition: '../shop' }).success,
        ).toBe(false);
    });
});
