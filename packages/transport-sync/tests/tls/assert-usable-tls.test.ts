import { describe, expect, it } from 'vitest';

import { assertUsableTls } from '../../src/tls/assert-usable-tls.js';

const PLAIN = { rejectUnauthorized: true, ALPNProtocols: ['http/1.1'] };

describe('the TLS settings of a send', () => {
    it('names the cipher list no handshake can start with', () => {
        expect(() => {
            assertUsableTls({ ...PLAIN, ciphers: 'NADA' });
        }).toThrow(expect.objectContaining({ reason: 'tls-ciphers' }));
    });

    it('lets through settings that name nothing', () => {
        expect(() => {
            assertUsableTls(PLAIN);
        }).not.toThrow();
    });
});
