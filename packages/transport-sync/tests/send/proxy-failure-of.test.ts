import { describe, expect, it } from 'vitest';

import { proxyFailureOf } from '../../src/send/proxy-failure-of.js';

const HOP = { url: 'https://api.test/', proxy: { url: 'http://ana:secreto@127.0.0.1:8080' } };

describe('the failure of a hop the proxy is to blame for', () => {
    it('names the proxy by host and port, never by who asks', () => {
        const failure = proxyFailureOf(new Error('Proxy response (407) !== 200'), HOP, false);

        expect(failure?.reason).toBe('proxy-refused');
        expect(failure?.message).toBe('proxy 127.0.0.1:8080: Proxy response (407) !== 200');
    });

    it('says nothing of a failure that is not the proxy', () => {
        expect(proxyFailureOf(new Error('other'), HOP, false)).toBeUndefined();
    });
});
