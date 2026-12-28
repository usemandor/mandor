import { describe, expect, it } from 'vitest';

import { CutResponseError } from '../../src/send/cut-response-error.js';
import type { SyncResponse } from '../../src/response/sync-response.js';

const response: SyncResponse = {
    status: 200,
    statusText: 'OK',
    httpVersion: '1.1',
    headers: [],
    body: { kind: 'inline', bytes: Buffer.from('start') },
    sizes: {
        transferredBytes: 5,
        bodyBytes: 5,
        decoded: true,
        requestHeaderBytes: 0,
        requestBodyBytes: 0,
        headerBytes: 0,
    },
    timings: { dnsMs: 0, connectMs: 0, tlsMs: 0, firstByteMs: 0, totalMs: 0, viaProxy: false },
    redirects: [],
};

describe('CutResponseError', () => {
    it('carries what arrived and why the rest did not', () => {
        const why = new Error('socket died');
        const error = new CutResponseError(why, response);

        expect(error).toMatchObject({ name: 'CutResponseError', message: 'socket died', why });
        expect(error.cause).toBe(why);
        expect(error.response).toBe(response);
    });
});
