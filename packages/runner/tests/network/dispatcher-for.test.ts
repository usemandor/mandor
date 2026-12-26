import { Agent, ProxyAgent, Socks5ProxyAgent } from 'undici';
import { describe, expect, it } from 'vitest';

import { dispatcherFor } from '../../src/network/dispatcher-for.js';

describe('the dispatcher of a request', () => {
    it('dials straight without a proxy', async () => {
        const dispatcher = dispatcherFor({ tls: {} });

        expect(dispatcher).toBeInstanceOf(Agent);
        await dispatcher.destroy();
    });

    it.each([
        ['http://127.0.0.1:1', ProxyAgent],
        ['https://127.0.0.1:1', ProxyAgent],
        ['socks5://127.0.0.1:1', Socks5ProxyAgent],
        ['socks5h://127.0.0.1:1', Socks5ProxyAgent],
    ])('goes through %s with the agent of its scheme', async (url, agent) => {
        const dispatcher = dispatcherFor({ proxy: { url }, tls: {} });

        expect(dispatcher).toBeInstanceOf(agent);
        await dispatcher.destroy();
    });

    it('fails for a scheme it does not speak instead of going direct', () => {
        expect(() => dispatcherFor({ proxy: { url: 'ftp://127.0.0.1:1' }, tls: {} })).toThrow(
            'the proxy ftp: is not supported',
        );
    });
});
