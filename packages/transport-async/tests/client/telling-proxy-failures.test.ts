import { EventEmitter } from 'node:events';
import { Agent } from 'node:http';
import { describe, expect, it } from 'vitest';

import { ProxyDialError } from '../../src/client/proxy-dial-error.js';
import { tellingProxyFailures } from '../../src/client/telling-proxy-failures.js';

type Connect = (request: EventEmitter, options: object) => Promise<unknown>;

/** What a dial through `url` fails with when its agent fails with `raised`. */
function dialFailure(url: string, raised: Error): Promise<unknown> {
    const agent = new Agent();

    Reflect.set(agent, 'connect', () => Promise.reject(raised));

    const connect = Reflect.get(tellingProxyFailures(agent, new URL(url)), 'connect') as Connect;

    return connect(new EventEmitter(), {}).catch((error: unknown) => error);
}

function unresolved(hostname: string): Error {
    return Object.assign(new Error(`getaddrinfo ENOTFOUND ${hostname}`), { hostname });
}

describe('a dial the proxy stops', () => {
    it.each([
        ['socks5://127.0.0.1', 'proxy-auth'],
        ['socks5://ana:secreto@127.0.0.1', 'proxy-refused'],
    ])('names the proxy by host and port, never by who asks: %s', async (url, reason) => {
        const failure = await dialFailure(url, new Error('Socks5 Authentication failed'));

        expect(failure).toBeInstanceOf(ProxyDialError);
        expect(failure).toHaveProperty('reason', reason);
        expect(failure).toHaveProperty(
            'message',
            'proxy 127.0.0.1:1080: Socks5 Authentication failed',
        );
    });

    it('blames the proxy for its own name that does not resolve, not for the one of the server', async () => {
        const ofProxy = unresolved('proxy.invalid');
        const ofServer = unresolved('api.invalid');

        const blamed = await dialFailure('http://proxy.invalid:8080', ofProxy);

        expect(blamed).toHaveProperty('reason', 'proxy-failed');
        expect(await dialFailure('socks5://proxy.invalid', ofServer)).toBe(ofServer);
    });
});
