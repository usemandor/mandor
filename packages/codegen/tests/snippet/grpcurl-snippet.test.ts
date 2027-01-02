import { describe, expect, it } from 'vitest';

import { commandRequestOf } from '../../src/curl/command-request-of.js';
import { grpcurlSnippetOf } from '../../src/snippet/grpcurl-snippet.js';
import type { SnippetRequest } from '../../src/snippet/snippet-request.js';

function call(url: string, fields: Partial<SnippetRequest> = {}): SnippetRequest {
    return {
        method: 'POST',
        url,
        headers: [],
        body: { type: 'text', contentType: 'application/grpc', text: '' },
        call: { method: 'a.B/C' },
        ...fields,
    };
}

describe('a gRPC call written as grpcurl', () => {
    it('writes a plain call with its metadata and message, one flag a line', () => {
        const request = call('http://localhost:50051', {
            headers: [['authorization', "Bearer o'k"]],
            body: { type: 'text', contentType: 'application/grpc', text: '{"name":"ana"}' },
        });

        expect(grpcurlSnippetOf(request, {})).toBe(
            `grpcurl \\\n  -plaintext \\\n  -H $'authorization: Bearer o\\'k' \\\n  -d '{"name":"ana"}' \\\n  'localhost:50051' 'a.B/C'`,
        );
    });

    it('goes over TLS, unchecked when the request does not check, with the port it means', () => {
        expect(grpcurlSnippetOf(call('https://api.test/'), { validateTls: false })).toBe(
            `grpcurl \\\n  -insecure \\\n  'api.test:443' 'a.B/C'`,
        );
        expect(grpcurlSnippetOf(call('grpc://[::1]:9'), {})).toContain("'[::1]:9'");
        expect(grpcurlSnippetOf(call('grpc://api.test'), {})).toContain("'api.test:80'");
    });

    it('takes an address with no scheme for a plain one, as it was dialled', () => {
        expect(grpcurlSnippetOf(call('localhost:50051'), {})).toBe(
            `grpcurl \\\n  -plaintext \\\n  'localhost:50051' 'a.B/C'`,
        );
    });

    it('is read back as the call it was written from', () => {
        const request = call('grpcs://api.test:1', {
            headers: [['x-a', '1']],
            body: { type: 'text', contentType: 'application/grpc', text: '{"a":1}' },
            call: {
                method: 'a.B/C',
                authority: 'in.test',
                deadlineMs: 2500,
                connectTimeoutMs: 3000,
                keepaliveMs: 30_000,
                includeDefaults: true,
            },
        });

        expect(commandRequestOf(grpcurlSnippetOf(request, {}))).toEqual({
            kind: 'grpc',
            request: {
                url: 'grpcs://api.test:1',
                headers: [{ key: 'x-a', value: '1', enabled: true }],
                settings: {},
                grpc: { ...request.call, message: '{"a":1}' },
            },
            notices: [],
        });
    });
});
