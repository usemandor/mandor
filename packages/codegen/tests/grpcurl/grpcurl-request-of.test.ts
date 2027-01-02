import { describe, expect, it } from 'vitest';

import { commandRequestOf } from '../../src/curl/command-request-of.js';
import { grpcurlRequestOf } from '../../src/grpcurl/grpcurl-request-of.js';

const CALL = 'localhost:50051 helloworld.Greeter/SayHello';

describe('reading a grpcurl command', () => {
    it('takes its server, its method, its message and its metadata', () => {
        const command = `$ grpcurl -plaintext \\\n  -H 'authorization: Bearer {{token}}' \\\n  -d '{"name":"ana"}' \\\n  ${CALL}`;

        expect(commandRequestOf(command)).toEqual({
            kind: 'grpc',
            request: {
                url: 'localhost:50051',
                headers: [{ key: 'authorization', value: 'Bearer {{token}}', enabled: true }],
                settings: {},
                grpc: { method: 'helloworld.Greeter/SayHello', message: '{"name":"ana"}' },
            },
            notices: [],
        });
    });

    it('goes over TLS unless the command says plaintext, and unchecked when it says so', () => {
        expect(grpcurlRequestOf(`grpcurl -insecure ${CALL}`)).toMatchObject({
            request: { url: 'grpcs://localhost:50051', settings: { validateTls: false } },
        });
    });

    it('reads a method written with a dot, and a fenced paste of a page', () => {
        const command = '```sh\ngrpcurl -plaintext host:1 a.b.Svc.Get\n```';

        expect(grpcurlRequestOf(command)).toMatchObject({
            request: { url: 'host:1', grpc: { method: 'a.b.Svc/Get' } },
            notices: [],
        });
    });

    it('keeps the times in milliseconds, the authority and the defaults', () => {
        const command = `grpcurl --plaintext -max-time 2.5 -connect-timeout=3 -keepalive-time 30 -authority api.test -emit-defaults ${CALL}`;

        expect(grpcurlRequestOf(command)).toMatchObject({
            request: {
                grpc: {
                    deadlineMs: 2500,
                    connectTimeoutMs: 3000,
                    keepaliveMs: 30_000,
                    authority: 'api.test',
                    includeDefaults: true,
                },
            },
        });
    });

    it('says what it leaves out: files of the computer, unknown flags and extra words', () => {
        const command = `grpcurl -proto a.proto -v -nope -d @ ${CALL} extra`;

        expect(grpcurlRequestOf(command)).toMatchObject({
            notices: [
                { code: 'unsupportedOption', subject: '-proto' },
                { code: 'unknownOption', subject: '-nope' },
                { code: 'unsupportedOption', subject: '-d @' },
                { code: 'extraUrl', subject: 'extra' },
            ],
        });
    });

    it('says a time it cannot keep', () => {
        expect(grpcurlRequestOf(`grpcurl -max-time soon ${CALL}`)).toMatchObject({
            notices: [{ code: 'settingOutOfRange', subject: '-max-time' }],
        });
    });

    it('does not hide a bug of its own behind an invalid result', () => {
        // A value outside its type stands in for a bug of its own: what breaks is no command to report.
        expect(() => {
            Reflect.apply(commandRequestOf, undefined, [null]);
        }).toThrow(TypeError);
    });

    it.each([
        ['a command that only asks the server', 'grpcurl -plaintext localhost:1 list', 'notACall'],
        ['a command with no server', 'grpcurl -plaintext', 'noUrl'],
        ['a flag with no value', 'grpcurl -d', 'missingArgument'],
    ])('does not read %s', (_what, command, reason) => {
        expect(commandRequestOf(command)).toMatchObject({ kind: 'invalid', reason });
    });
});

describe('telling a curl from a grpcurl', () => {
    it('reads a curl as a curl', () => {
        expect(commandRequestOf('curl http://api.test')).toMatchObject({ kind: 'parsed' });
    });

    it('reads as a curl the command that only names grpcurl further down', () => {
        const command = "curl http://api.test -d '\ngrpcurl x y'";

        expect(commandRequestOf(command)).toMatchObject({ kind: 'parsed' });
    });

    it('reads as a grpcurl the command that only names curl further down', () => {
        const command = `grpcurl api.test:1 a.B/C -d '\ncurl http://x'`;

        expect(commandRequestOf(command)).toMatchObject({ kind: 'grpc' });
    });

    it('refuses a text that is neither', () => {
        expect(commandRequestOf('hello')).toEqual({ kind: 'invalid', reason: 'notCurl' });
    });
});
