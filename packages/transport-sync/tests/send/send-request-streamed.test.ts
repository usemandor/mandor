import { createHash } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';

import { signAwsV4 } from '../../src/auth/sign-aws-v4.js';
import type { StreamedBody } from '../../src/request/streamed-body.js';
import type { SyncRequest } from '../../src/request/sync-request.js';
import { sendRequest } from '../../src/send/send-request.js';

/** What the server read of one request. */
type Seen = { url: string; headers: http.IncomingHttpHeaders; body: Buffer };

type Answer = (seen: Seen, response: http.ServerResponse) => void;

const PIECES = ['first piece, ', 'second piece, ', 'third piece'];
const WHOLE = PIECES.join('');

type Readings = { pieces: number; closed: number };

/** A long body that cancels its send as its third piece is read, and counts what was read of it. */
function cancellingBody(size: number, cancel: AbortController, readings: Readings): StreamedBody {
    function count(): void {
        readings.pieces += 1;

        if (readings.pieces === 3) {
            cancel.abort();
        }
    }

    async function* chunks() {
        try {
            while (readings.pieces < 1000) {
                count();
                yield await Promise.resolve(Buffer.alloc(size));
            }
        } finally {
            readings.closed += 1;
        }
    }

    return { byteLength: 1 << 30, chunks };
}

let server: http.Server | undefined;

afterEach(async () => {
    server?.closeAllConnections();
    await new Promise((resolve) => {
        if (server === undefined) {
            resolve(undefined);
        } else {
            server.close(resolve);
        }
    });
    server = undefined;
});

async function listening(handler: http.RequestListener): Promise<string> {
    const started = http.createServer(handler);

    server = started;
    await new Promise<void>((resolve) => {
        started.listen(0, '127.0.0.1', resolve);
    });

    return `http://127.0.0.1:${String((started.address() as AddressInfo).port)}`;
}

/** A server that reads each request whole, keeps it and answers as told. */
async function reading(answer: Answer): Promise<{ origin: string; seen: Seen[] }> {
    const seen: Seen[] = [];
    const origin = await listening((request, response) => {
        const chunks: Buffer[] = [];

        request.on('data', (chunk: Buffer) => chunks.push(chunk));
        request.on('end', () => {
            const one = {
                url: request.url ?? '',
                headers: request.headers,
                body: Buffer.concat(chunks),
            };

            seen.push(one);
            answer(one, response);
        });
    });

    return { origin, seen };
}

/** A body read piece by piece, counting how many readings began and how many were closed. */
function pieces(of: readonly string[] = PIECES) {
    const readings = { opened: 0, closed: 0 };
    const body: StreamedBody = {
        byteLength: Buffer.byteLength(of.join('')),
        async *chunks() {
            readings.opened += 1;

            try {
                for (const piece of of) {
                    yield await Promise.resolve(Buffer.from(piece));
                }
            } finally {
                readings.closed += 1;
            }
        },
    };

    return { body, readings };
}

function request(url: string, overrides: Partial<SyncRequest> = {}): SyncRequest {
    const base: SyncRequest = {
        method: 'POST',
        url,
        headers: [],
        spill: {
            open: () => Promise.reject(new Error('the spill must not open')),
            thresholdBytes: 1 << 20,
        },
        timeouts: { connectMs: 2_000, totalMs: 5_000 },
        tls: { verify: false },
        redirects: { follow: true, max: 5 },
    };

    return Object.assign(base, overrides);
}

function send(asked: SyncRequest, signal = new AbortController().signal) {
    return sendRequest(asked, signal);
}

describe('sending a body that is read as it goes', () => {
    it('sends it under its length, never chunked, and closes the reading', async () => {
        const { origin, seen } = await reading((_one, response) => response.end('ok'));
        const { body, readings } = pieces();

        const response = await send(request(origin, { body }));

        expect(seen[0]?.body.toString()).toBe(WHOLE);
        expect(seen[0]?.headers['content-length']).toBe(String(WHOLE.length));
        expect(seen[0]?.headers['transfer-encoding']).toBeUndefined();
        expect(response.sizes.requestBodyBytes).toBe(WHOLE.length);
        expect(readings).toEqual({ opened: 1, closed: 1 });
    });

    it.each([307, 308])('reads it again for the hop a %d sends it to', async (status) => {
        const { origin, seen } = await reading((one, response) => {
            response.writeHead(one.url === '/' ? status : 200, { location: '/there' });
            response.end();
        });
        const { body, readings } = pieces();

        await send(request(`${origin}/`, { body }));

        expect(seen.map((one) => one.body.toString())).toEqual([WHOLE, WHOLE]);
        expect(readings).toEqual({ opened: 2, closed: 2 });
    });

    it('reads it again to answer a Digest challenge', async () => {
        const { origin, seen } = await reading((one, response) => {
            const answered = one.headers.authorization !== undefined;

            response.writeHead(answered ? 200 : 401, {
                'www-authenticate': 'Digest realm="r", nonce="n", qop="auth"',
            });
            response.end();
        });
        const { body } = pieces();

        const response = await send(
            request(origin, { body, auth: { scheme: 'digest', username: 'u', password: 'p' } }),
        );

        expect(response.status).toBe(200);
        expect(seen.map((one) => one.body.toString())).toEqual([WHOLE, WHOLE]);
    });

    it('hashes it for a Digest that covers the body, as the same bytes held would', async () => {
        const answers: string[] = [];
        const { origin } = await reading((one, response) => {
            const line = one.headers.authorization;

            answers.push(line ?? '');
            response.writeHead(line === undefined ? 401 : 200, {
                'www-authenticate': 'Digest realm="r", nonce="n", qop="auth-int"',
            });
            response.end();
        });
        const auth = { scheme: 'digest', username: 'u', password: 'p' } as const;

        await send(request(origin, { body: pieces().body, auth }));

        const cnonce = /cnonce="([^"]+)"/.exec(answers[1] ?? '')?.[1] ?? '';
        const md5 = (text: string) => createHash('md5').update(text).digest('hex');
        const part = md5(`POST:/:${md5(WHOLE)}`);
        const expected = md5(`${md5('u:r:p')}:n:00000001:${cnonce}:auth-int:${part}`);

        expect(answers[1]).toContain(`response="${expected}"`);
    });

    it('signs it for AWS by the hash of its bytes, worked out a piece at a time', async () => {
        const { origin, seen } = await reading((_one, response) => response.end());
        const auth = {
            scheme: 'awsv4',
            accessKeyId: 'AKID',
            secretAccessKey: 'secret',
            region: 'us-east-1',
            service: 's3',
        } as const;
        const headers = [['X-Amz-Date', '20260101T000000Z']] as const;

        await send(request(origin, { headers, auth, body: Buffer.from(WHOLE) }));
        await send(request(origin, { headers, auth, body: pieces().body }));

        const hash = createHash('sha256').update(WHOLE).digest('hex');

        expect(seen[1]?.headers['x-amz-content-sha256']).toBe(hash);
        expect(seen[1]?.headers.authorization).toBe(seen[0]?.headers.authorization);
        expect(seen[1]?.body.toString()).toBe(WHOLE);
    });

    it('keeps the length and the hash the request writes itself', async () => {
        const { origin, seen } = await reading((_one, response) => response.end());
        const auth = { scheme: 'awsv4', accessKeyId: 'a', secretAccessKey: 'b' } as const;
        const headers = [
            ['Content-Length', String(WHOLE.length)],
            ['x-amz-content-sha256', 'UNSIGNED-PAYLOAD'],
        ] as const;

        await send(request(origin, { body: pieces().body, headers, auth }));

        expect(seen[0]?.headers['content-length']).toBe(String(WHOLE.length));
        expect(seen[0]?.headers['x-amz-content-sha256']).toBe('UNSIGNED-PAYLOAD');
        expect(seen[0]?.body.toString()).toBe(WHOLE);
    });

    it('is never signed for AWS before its hash is known', () => {
        const asked = request('http://a.test/x', { body: pieces().body });

        expect(() =>
            signAwsV4(asked, { accessKeyId: 'a', secretAccessKey: 'b' }, new Date()),
        ).toThrow(TypeError);
    });

    it('ends with the very error of a body that could not be read to its end', async () => {
        const { origin, seen } = await reading((_one, response) => response.end());
        const broken = new Error('the file changed');
        const body: StreamedBody = {
            byteLength: 100,
            async *chunks() {
                yield await Promise.resolve(Buffer.from('half'));
                throw broken;
            },
        };

        await expect(send(request(origin, { body }))).rejects.toBe(broken);
        expect(seen).toEqual([]);
    });

    it('closes the reading of a send that is cancelled while it goes out', async () => {
        const origin = await listening((incoming) => incoming.resume());
        const cancel = new AbortController();
        const readings = { pieces: 0, closed: 0 };
        const body = cancellingBody(1 << 16, cancel, readings);

        await expect(send(request(origin, { body }), cancel.signal)).rejects.toMatchObject({
            reason: 'aborted',
        });
        expect(readings.closed).toBe(1);
    });

    it('stops hashing a body when the send is cancelled before it goes out', async () => {
        const origin = await listening((incoming) => incoming.resume());
        const cancel = new AbortController();
        const readings = { pieces: 0, closed: 0 };
        const body = cancellingBody(16, cancel, readings);
        const auth = { scheme: 'awsv4', accessKeyId: 'a', secretAccessKey: 'b' } as const;

        await expect(send(request(origin, { body, auth }), cancel.signal)).rejects.toMatchObject({
            reason: 'aborted',
        });
        expect(readings).toEqual({ pieces: 3, closed: 1 });
    });

    it('keeps the answer of a server that replies without reading the body, and closes it', async () => {
        // It leaves the connection for the client to close, as servers do: Windows throws away an
        // answer not read yet when the other side cuts with a body still on its way.
        const origin = await listening((incoming) => {
            incoming.socket.write('HTTP/1.1 413 No\r\nContent-Length: 0\r\n\r\n');
        });
        const readings = { closed: 0 };
        const body: StreamedBody = {
            byteLength: 1 << 26,
            async *chunks() {
                try {
                    for (let sent = 0; sent < 1 << 10; sent += 1) {
                        yield await Promise.resolve(Buffer.alloc(1 << 16));
                    }
                } finally {
                    readings.closed += 1;
                }
            },
        };

        const response = await send(request(origin, { body }));

        expect(response.status).toBe(413);
        expect(readings.closed).toBe(1);
    });
});
