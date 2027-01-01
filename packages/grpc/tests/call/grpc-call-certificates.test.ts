import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { ClientCertificateError } from '../../src/network/client-certificate-error.js';
import type { GrpcTls } from '../../src/network/grpc-connection.js';
import { loadReflectionContract } from '../../src/reflection/load-reflection-contract.js';
import { runCall } from '../support/run-call.js';

function read(name: string): Buffer {
    return readFileSync(new URL(`../support/tls/${name}`, import.meta.url));
}

const CERT = read('cert.pem').toString();
const KEY = read('key.pem').toString();
const LOCKED_KEY = read('key-encrypted.pem').toString();
const PFX = new Uint8Array(read('client.p12'));

const URL_OF_NOBODY = 'grpcs://localhost:1';

function refusalOf(tls: GrpcTls): unknown {
    try {
        runCall('Unary', { url: URL_OF_NOBODY, tls }).call.dispose();
    } catch (error) {
        return error;
    }

    return undefined;
}

describe('a client certificate that cannot be used', () => {
    it.each<[string, GrpcTls]>([
        ['a certificate that is not PEM', { cert: 'hello', key: KEY }],
        ['a key that is not PEM', { cert: CERT, key: 'hello' }],
        ['a bundle that is not PKCS#12', { pfx: new Uint8Array([1, 2, 3]) }],
    ])('says it is the certificate for %s', (_name, tls) => {
        const refusal = refusalOf(tls);

        expect(refusal).toMatchObject({
            name: 'ClientCertificateError',
            reason: 'client-certificate',
        });
        expect(String(refusal)).toContain('the client certificate cannot be used: ');
        expect(String(refusal)).not.toMatch(/error:[0-9A-F]+/);
    });

    it.each<[string, GrpcTls]>([
        ['a locked key with no passphrase', { cert: CERT, key: LOCKED_KEY }],
        ['a locked key with another one', { cert: CERT, key: LOCKED_KEY, passphrase: 'hush' }],
        ['a bundle with another one', { pfx: PFX, passphrase: 'hush' }],
    ])('says it is the passphrase for %s', (_name, tls) => {
        const refusal = refusalOf(tls);

        expect(refusal).toMatchObject({
            name: 'ClientCertificateError',
            reason: 'tls-passphrase',
        });
        expect(String(refusal)).toContain('the passphrase does not open the client key');
        expect(String(refusal)).not.toContain('hush');
    });

    it('takes the locked key with its passphrase', () => {
        expect(refusalOf({ cert: CERT, key: LOCKED_KEY, passphrase: 'mandor' })).toBeUndefined();
    });

    it('stops a reading of the contract the same way', async () => {
        const reading = loadReflectionContract({
            url: URL_OF_NOBODY,
            tls: { cert: 'hello', key: KEY },
        });

        await expect(reading).rejects.toBeInstanceOf(ClientCertificateError);
    });
});
