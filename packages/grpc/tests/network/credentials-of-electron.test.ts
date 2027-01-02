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

import { credentialsOf } from '../../src/network/credentials-of.js';

describe('the client certificate of a gRPC call, as Electron refuses it', () => {
    beforeEach(() => {
        refuse.words = '';
    });

    it.each([
        ['tls-passphrase', 'error:1e000065:Cipher functions:OPENSSL_internal:BAD_DECRYPT'],
        ['tls-passphrase', 'INCORRECT_PASSWORD'],
        ['client-certificate', 'error:0900006e:PEM routines:OPENSSL_internal:NO_START_LINE'],
        ['client-certificate', 'BAD_PKCS12_DATA'],
    ])('tells %s from %s', (reason, words) => {
        refuse.words = words;

        expect(() => credentialsOf(true, {})).toThrow(expect.objectContaining({ reason }));
    });
});
