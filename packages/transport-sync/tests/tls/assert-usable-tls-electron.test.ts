import type * as TlsModule from 'node:tls';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const refuse = vi.hoisted(() => ({ words: '' }));

// The tests run on Node, which carries OpenSSL: what BoringSSL says can only be played.
vi.mock('node:tls', async (load) => ({
    ...(await load<typeof TlsModule>()),
    createSecureContext: (options: object) => {
        if ('key' in options) {
            throw new Error(refuse.words);
        }
    },
}));

import { assertUsableTls } from '../../src/tls/assert-usable-tls.js';

describe('the TLS settings, as Electron refuses them', () => {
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
            assertUsableTls({ key: 'a key', ALPNProtocols: [], rejectUnauthorized: true });
        }).toThrow(expect.objectContaining({ reason }));
    });
});
