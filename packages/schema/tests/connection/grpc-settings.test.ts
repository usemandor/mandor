import { describe, expect, it } from 'vitest';

import { FACTORY_CONNECTION_DEFAULTS } from '../../src/connection/connection-settings.js';
import { resolvedGrpc } from '../../src/connection/grpc-settings.js';

describe('resolvedGrpc', () => {
    it('fills what the file left out, its limits with the ones of a websocket', () => {
        const { maximumMessageSizeKiB, verifyCertificate } = FACTORY_CONNECTION_DEFAULTS.websocket;

        expect(resolvedGrpc({})).toEqual({
            includeDefaults: true,
            maximumMessageSizeKiB,
            verifyCertificate,
        });
    });

    it('keeps what the connection decided, and says no authority left blank', () => {
        const grpc = {
            authority: '',
            deadlineMs: 5_000,
            definition: 'echo',
            includeDefaults: false,
            keepaliveMs: 30_000,
            maximumMessageSizeKiB: 64,
            verifyCertificate: false,
        };
        const { authority, ...kept } = grpc;

        expect(resolvedGrpc({ grpc })).toEqual(kept);
        expect(resolvedGrpc({ grpc: { authority: 'api.internal' } }).authority).toBe(
            'api.internal',
        );
        expect(authority).toBe('');
    });
});
