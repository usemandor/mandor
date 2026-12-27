// `socket-network.ts`: what of the network of a url travels beside the open of a socket.
import { describe, expect, it } from 'vitest';

import { NO_RECONNECT, networkFieldsOf } from '../../src/socket/socket-network.js';

describe('the network an open carries', () => {
    it('names no proxy and no certificates when the settings have none', () => {
        expect(networkFieldsOf({ tls: {} })).toEqual({});
    });

    it('names the proxy and the certificates the settings have', () => {
        const proxy = { url: 'http://proxy.test:8080' };
        const tls = { ca: '-----BEGIN CERTIFICATE-----' };

        expect(networkFieldsOf({ proxy, tls })).toEqual({ proxy, tls });
    });

    it('asks a socket that must not retry for no attempt at all', () => {
        expect(NO_RECONNECT.maxAttempts).toBe(0);
    });
});
