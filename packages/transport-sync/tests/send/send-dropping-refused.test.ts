import { describe, expect, it } from 'vitest';

import type { SyncRequest } from '../../src/request/sync-request.js';
import { sendDroppingRefused } from '../../src/send/send-dropping-refused.js';

const HOP: SyncRequest = {
    method: 'GET',
    url: 'https://api.test/',
    headers: [['Proxy-Connection', 'keep-alive']],
    spill: { open: () => Promise.reject(new Error('never')), thresholdBytes: 1 },
    timeouts: { connectMs: 1, totalMs: 1 },
    tls: { verify: true },
    redirects: { follow: true, max: 1 },
};

/** A send that fails the first time as undici fails it, then answers with the lines it was handed. */
function failingOnce(code: string): (request: SyncRequest) => Promise<number> {
    let calls = 0;

    return (request) => {
        calls += 1;

        return calls === 1
            ? Promise.reject(
                  new Error('refused', { cause: Object.assign(new Error(code), { code }) }),
              )
            : Promise.resolve(request.headers.length);
    };
}

describe('a hop HTTP/2 refuses', () => {
    it('goes again without the lines that protocol has no place for', async () => {
        const send = failingOnce('ERR_HTTP2_INVALID_CONNECTION_HEADERS');

        await expect(sendDroppingRefused(HOP, send)).resolves.toBe(0);
    });

    it('fails as it did for any other reason', async () => {
        await expect(sendDroppingRefused(HOP, failingOnce('ECONNRESET'))).rejects.toThrow(
            'refused',
        );
    });
});
