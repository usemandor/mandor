// isolation-policy: undici warns once per process, so this file needs a module graph of its own.
import type * as Undici from 'undici';
import { describe, expect, it, vi } from 'vitest';

import { dispatcherFor } from '../../src/network/dispatcher-for.js';

// The real agent, which also says something of its own while it is built.
vi.mock('undici', async (original) => {
    const undici = await original<typeof Undici>();

    class Socks5ProxyAgent extends undici.Socks5ProxyAgent {
        constructor(...options: ConstructorParameters<typeof undici.Socks5ProxyAgent>) {
            super(...options);
            process.emitWarning('another warning');
        }
    }

    return { ...undici, Socks5ProxyAgent };
});

describe('a dispatcher through a SOCKS5 proxy', () => {
    it('is built without a warning about it, and other warnings still come out', async () => {
        const warned: string[] = [];
        const listen = (warning: Error): number => warned.push(warning.message);

        process.on('warning', listen);
        const agent = dispatcherFor({ proxy: { url: 'socks5://127.0.0.1:1' }, tls: {} });

        await new Promise((resolve) => setImmediate(resolve));
        process.off('warning', listen);
        await agent.close();

        expect(warned).toEqual(['another warning']);
    });
});
