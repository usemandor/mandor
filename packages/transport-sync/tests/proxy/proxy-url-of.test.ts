import { describe, expect, it } from 'vitest';

import { proxyUrlOf } from '../../src/proxy/proxy-url-of.js';

describe('the address of a proxy', () => {
    it('parses one that names a host', () => {
        expect(proxyUrlOf('http://127.0.0.1:8080').host).toBe('127.0.0.1:8080');
    });

    it.each([
        ['http://', 'http://'],
        ['http://ana:secreto@host:99999', 'http://host:99999'],
    ])('names the proxy it cannot read, without who asks: %s', (written, shown) => {
        expect(() => proxyUrlOf(written)).toThrow(`the proxy URL is not valid: ${shown}`);
    });
});
