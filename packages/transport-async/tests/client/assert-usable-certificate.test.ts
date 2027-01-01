import { describe, expect, it } from 'vitest';

import { assertUsableCertificate } from '../../src/client/assert-usable-certificate.js';
import { ClientCertError } from '../../src/client/client-cert-error.js';

const DAMAGED = { pfx: new Uint8Array([1, 2, 3]) };

describe('the client certificate of a connection', () => {
    it.each(['wss://api.test', 'mqtts://api.test'])(
        'is refused before dialing %s when no handshake can start with it',
        (url) => {
            expect(() => {
                assertUsableCertificate(url, DAMAGED);
            }).toThrow(ClientCertError);
        },
    );

    it('is read for a bare STOMP socket over TLS', () => {
        expect(() => {
            assertUsableCertificate('stomps://broker.test', DAMAGED);
        }).toThrow(ClientCertError);
    });

    it.each(['ws://api.test', 'http://api.test', 'stomp://broker.test'])(
        'is never read for %s',
        (url) => {
            expect(() => {
                assertUsableCertificate(url, DAMAGED);
            }).not.toThrow();
        },
    );
});
