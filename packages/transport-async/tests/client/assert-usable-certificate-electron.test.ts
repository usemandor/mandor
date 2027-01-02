import type * as TlsModule from 'node:tls';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const refuse = vi.hoisted(() => ({ words: '' }));

// The tests run on Node, which carries OpenSSL: what BoringSSL says can only be played.
vi.mock('node:tls', async (load) => ({
    ...(await load<typeof TlsModule>()),
    createSecureContext: () => {
        throw new Error(refuse.words);
    },
}));

import { assertUsableCertificate } from '../../src/client/assert-usable-certificate.js';

describe('the client certificate, as Electron refuses it', () => {
    beforeEach(() => {
        refuse.words = '';
    });

    it.each([
        ['tls-passphrase', 'error:1e000065:Cipher functions:OPENSSL_internal:BAD_DECRYPT'],
        ['tls-passphrase', 'INCORRECT_PASSWORD'],
        ['tls-client-cert', 'error:0900006e:PEM routines:OPENSSL_internal:NO_START_LINE'],
        ['tls-client-cert', 'BAD_PKCS12_DATA'],
    ])('tells %s from %s', (reason, words) => {
        refuse.words = words;

        expect(() => {
            assertUsableCertificate('wss://api.test', {});
        }).toThrow(expect.objectContaining({ reason }));
    });
});
