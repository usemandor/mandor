import { describe, expect, it } from 'vitest';

import { connectionWords } from '../../src/call/connection-words.js';
import { opensslWords } from '../../src/network/openssl-words.js';
import { proxyOf } from '../../src/network/proxy-of.js';
import { reply, startRawServer } from '../support/raw-server.js';
import { runCall } from '../support/run-call.js';
import { started } from '../support/started.js';

async function endOf(url: string, options: Omit<Parameters<typeof runCall>[1], 'url'> = {}) {
    const run = runCall('Unary', { url, ...options });

    run.call.send('{}');

    return run.end;
}

describe('the words of a failure', () => {
    it('drops the advice of Node about its own flags', () => {
        expect(
            connectionWords(
                'self-signed certificate; if the root CA is installed locally, try running Node.js with --use-system-ca',
            ),
        ).toBe('self-signed certificate');
    });

    it('keeps only the reason of what OpenSSL says', () => {
        const said =
            '80850000:error:0A00010B:SSL routines:tls_validate_record_header:wrong version number:c:\\ws\\deps\\openssl\\ssl\\record\\tlsany_meth.c:78:\n';
        const alert =
            'C0AC:error:0A00045C:SSL routines:ssl3_read_bytes:tlsv13 alert certificate required:../ssl/record/rec_layer_s3.c:1605:SSL alert number 116\n';

        expect(connectionWords(said)).toBe('wrong version number');
        expect(connectionWords(alert)).toBe('tlsv13 alert certificate required');
    });

    it('says in the same words what BoringSSL says, which Electron carries', () => {
        const at = '..\\..\\third_party\\boringssl\\src\\ssl\\tls_record.cc';
        const said = `8901888:error:100000f7:SSL routines:OPENSSL_internal:WRONG_VERSION_NUMBER:${at}:127:\n`;
        const alert = `8901888:error:1000045c:SSL routines:OPENSSL_internal:TLSV1_ALERT_CERTIFICATE_REQUIRED:${at}:491:SSL alert number 116\n`;

        expect(connectionWords(said)).toBe('wrong version number');
        expect(connectionWords(alert)).toBe('tlsv1 alert certificate required');
        expect(opensslWords('INCORRECT_PASSWORD')).toBe('incorrect password');
        expect(opensslWords('ECONNRESET')).toBe('ECONNRESET');
    });

    it('finds what OpenSSL says inside other words, and in its short form', () => {
        const short = 'error:0480006C:PEM routines::no start line';

        expect(opensslWords(`write EPROTO ${short}`)).toBe('write EPROTO no start line');
        expect(opensslWords('a server said: error: no such thing')).toBe(
            'a server said: error: no such thing',
        );
    });

    it('says so of a port without TLS', async () => {
        const plain = await started(startRawServer(() => undefined));
        const end = await endOf(`grpcs://127.0.0.1:${String(plain.port)}`);

        expect(end).toMatchObject({ failure: 'server-without-tls' });
        expect(end.message).toContain('wrong version number');
        expect(end.message).not.toMatch(/error:[0-9A-F]+|\.c:\d+|\n/);
    });

    it('says a deadline passed without the notes of the library', async () => {
        const mute = await started(startRawServer(() => undefined));
        const end = await endOf(mute.url, { deadlineMs: 150 });

        expect(end).toMatchObject({ code: 4, source: 'client' });
        expect(end.message).toMatch(/^Deadline exceeded after [\d.]+s$/);
    });

    it('never rewrites what the server said', async () => {
        const said =
            'Deadline exceeded after 1s,as the server says; try running Node.js with --use-system-ca';
        const server = await started(
            startRawServer((stream) => {
                reply(stream, { trailers: { 'grpc-status': '4', 'grpc-message': said } });
            }),
        );

        expect(await endOf(server.url)).toMatchObject({ source: 'server', message: said });
    });

    it.each(['no es url', 'http://', 'localhost:3128'])(
        'says %s is not the URL of a proxy',
        (url) => {
            expect(() => proxyOf(url)).toThrow(
                'the proxy is not a URL: write it as http://host:port',
            );
        },
    );
});
