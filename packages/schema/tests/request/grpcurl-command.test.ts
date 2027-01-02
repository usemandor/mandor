import { describe, expect, it } from 'vitest';

import { commandFinder } from '../../src/request/command-line.js';
import { commandParseSchema } from '../../src/request/command-parse.js';
import { grpcurlCommandFrom } from '../../src/request/grpcurl-command.js';

describe('finding a grpcurl command in what was pasted', () => {
    it('finds it behind a prompt or at the end of a path', () => {
        expect(grpcurlCommandFrom('$ grpcurl host:1 a.B/C')).toBe('grpcurl host:1 a.B/C');
        expect(grpcurlCommandFrom("'/opt/my tools/grpcurl' -v")).toBe("'/opt/my tools/grpcurl' -v");
    });

    it('finds none in a curl, nor in a word that only ends the same', () => {
        expect(grpcurlCommandFrom('curl http://api.test')).toBeNull();
        expect(commandFinder('curl')('grpcurl host:1')).toBeNull();
    });
});

describe('what a pasted command says', () => {
    const request = {
        url: 'host:1',
        headers: [],
        settings: {},
        grpc: { method: 'a.B/C', message: '' },
    };

    it('is a gRPC call as much as a request of HTTP', () => {
        const parse = { kind: 'grpc', request, notices: [] };

        expect(commandParseSchema.parse(parse)).toEqual(parse);
    });

    it('refuses a call with a field it does not know', () => {
        const parse = { kind: 'grpc', request: { ...request, method: 'GET' }, notices: [] };

        expect(commandParseSchema.safeParse(parse).success).toBe(false);
    });
});
