// isolation-policy: undici warns once per process, so this file needs a module graph of its own.
import { describe, expect, it } from 'vitest';

import type { SyncRequest } from '../../src/request/sync-request.js';
import { sendRequest } from '../../src/send/send-request.js';

const REQUEST: SyncRequest = {
    method: 'GET',
    url: 'http://nada.test/',
    headers: [],
    spill: {
        open: () => Promise.reject(new Error('the spill must not open')),
        thresholdBytes: 1 << 20,
    },
    timeouts: { connectMs: 2_000, totalMs: 5_000 },
    tls: { verify: true },
    redirects: { follow: true, max: 5 },
    proxy: { url: 'socks5://127.0.0.1:1' },
};

describe('a send through a SOCKS5 proxy', () => {
    it('writes no warning about it, and lets the other warnings out', async () => {
        const warned: string[] = [];
        const listen = (warning: Error): number => warned.push(warning.message);

        process.on('warning', listen);
        await sendRequest(REQUEST, new AbortController().signal).catch(() => undefined);
        process.emitWarning('another warning');
        await new Promise((resolve) => setImmediate(resolve));
        process.off('warning', listen);

        expect(warned).toEqual(['another warning']);
    });
});
