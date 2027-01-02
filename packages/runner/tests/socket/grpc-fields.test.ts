import { describe, expect, it } from 'vitest';

import { memoryTokenStore } from '../../src/auth/oauth/token-store.js';
import { grpcOpenFields } from '../../src/socket/grpc-fields.js';
import { resolveWsOpen } from '../../src/socket/resolve-ws-open.js';

function asIs(text: string): string {
    return text;
}

describe('what only a gRPC connection is opened with', () => {
    it('adds nothing to another transport', () => {
        expect(grpcOpenFields({ transport: 'websocket', grpc: {} }, undefined, asIs)).toEqual({});
    });

    it('resolves the authority and keeps the limits of its calls', () => {
        const grpc = { authority: '{{host}}', deadlineMs: 500, keepaliveMs: 1000 };
        const fields = grpcOpenFields({ transport: 'grpc', grpc }, undefined, () => 'api.test');

        expect(fields).toEqual({
            grpc: {
                authority: 'api.test',
                deadlineMs: 500,
                keepaliveMs: 1000,
                includeDefaults: true,
            },
        });
    });

    it('says only what a connection with no settings says', () => {
        const fields = grpcOpenFields({ transport: 'grpc' }, undefined, asIs);

        expect(fields).toEqual({ grpc: { includeDefaults: true } });
    });

    it('refuses an auth that signs an HTTP request', () => {
        const signing = { scheme: 'digest' as const, username: 'a', password: 'b' };

        expect(() => grpcOpenFields({ transport: 'grpc' }, signing, asIs)).toThrow(
            'signs an HTTP request',
        );
    });
});

describe('how a gRPC connection dials', () => {
    it('takes its metadata, its own settings and a url with no scheme typed', async () => {
        const place = { root: 'nowhere', repo: 'local', readSecret: () => Promise.resolve(null) };
        const input = {
            transport: 'grpc' as const,
            connectionId: 'echo',
            workspaceId: 'payments',
            environmentId: null,
            template: { url: 'api.test:443', headers: { 'x-key': 'k' } },
            grpc: { deadlineMs: 500 },
        };
        const { request } = await resolveWsOpen(place, input, {
            assertUrl: (_transport, value) => new URL(value),
            networkFor: () => Promise.resolve({ tls: {} }),
            oauth: { store: memoryTokenStore() },
        });

        expect(request).toMatchObject({
            url: 'grpc://api.test:443',
            headers: { 'x-key': 'k' },
            grpc: { deadlineMs: 500, includeDefaults: true },
        });
    });
});
