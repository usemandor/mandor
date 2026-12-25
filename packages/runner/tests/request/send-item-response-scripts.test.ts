import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runLimitsOf } from '@mandor/script';

import { rememberSessionSecrets } from '../../src/secret/session-secrets.js';
import { approvedScripts } from './support/approved-scripts.js';
import { startSendFixture, type SendFixture } from './support/send-fixture.js';

let fixture: SendFixture;

beforeEach(async () => {
    fixture = await startSendFixture(approvedScripts());
});

afterEach(async () => {
    await fixture.stop();
});

function scripts(onResponse: string, onBeforeRequest?: string) {
    const before =
        onBeforeRequest === undefined ? {} : { onBeforeRequest: { source: onBeforeRequest } };

    return { scripts: { onResponse: { source: onResponse }, ...before } };
}

function line(key: string, value: string) {
    return { key, value, enabled: true };
}

/** What the window heard of one send, phase by phase. */
function phasesOf(sendId: string) {
    return fixture.told.filter((push) => push.sendId === sendId).map(({ phase }) => phase);
}

/** A send that runs no script: it waits for the scripts of an answer before it, and ends. */
function settle() {
    return fixture.send({ url: '{{baseUrl}}/echo' }, { skipScripts: true });
}

/** A server that marks a secret when it is asked, as the person would while a send flies. */
async function markingServer(secret: string) {
    const server: Server = createServer((_request, response) => {
        rememberSessionSecrets([secret]);
        response.end('marked');
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    return {
        url: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`,
        close: () => {
            server.closeAllConnections();

            return new Promise((resolve) => server.close(resolve));
        },
    };
}

describe('a send whose scripts read its answer', () => {
    it('answers before them, and the next send waits for what they set', async () => {
        const sendId = crypto.randomUUID();
        const answer = await fixture.send(
            {
                url: '{{baseUrl}}/echo',
                headers: [line('X-Login', 'abc')],
                ...scripts(`
                    await mandor.sendRequest({ url: '${fixture.origin}/echo' });
                    mandor.variables.set('tok', mandor.response.json().headers['x-login']);
                    mandor.test('is 200', () => { if (mandor.response.status !== 200) throw new Error('no'); });
                `),
            },
            { sendId },
        );

        await fixture.send({ url: '{{baseUrl}}/echo', headers: [line('X-Tok', '{{tok}}')] });

        expect(answer.ok).toBe(true);
        expect(fixture.received.at(-1)?.headers['x-tok']).toBe('abc');
        expect(phasesOf(sendId)).toEqual(['before', 'response']);
        expect(fixture.told.find((push) => push.phase === 'response')?.tests).toEqual([
            { name: 'is 200', passed: true },
        ]);
    });

    /** The environment was deleted, or what scripts set was forgotten, while the send flew. */
    it('keeps nothing they set in a place that was cleared after the send began', async () => {
        const approved = approvedScripts();
        const place = { origin: 'local', workspaceId: 'payments', environmentId: 'local' };

        await fixture.stop();
        fixture = await startSendFixture(approved, {
            route: ({ url }) => {
                // Only the send under test: the one that settles would clear what it left.
                if (url === '/echo?first') {
                    approved.scriptVariables.clear(place);
                }

                return false;
            },
        });
        await fixture.send({
            url: '{{baseUrl}}/echo?first',
            ...scripts("mandor.variables.set('tok', 'late');"),
        });
        await settle();

        expect(fixture.told.filter((push) => push.phase === 'response')).toHaveLength(1);
        expect(approved.scriptVariables.values(place)).toEqual({});
    });

    it('hides from them a secret marked after the scripts before the send ran', async () => {
        const marker = await markingServer('late-secret-value');

        try {
            await fixture.send({
                url: '{{baseUrl}}/echo',
                headers: [line('X-Late', 'late-secret-value')],
                ...scripts(
                    `mandor.variables.set('seen', mandor.response.json().headers['x-late']);
                     mandor.variables.set('sent', mandor.request.headers.get('x-late'));`,
                    `await mandor.sendRequest({ url: '${marker.url}/mark' });`,
                ),
            });
            await fixture.send({
                url: '{{baseUrl}}/echo',
                headers: [line('X-Seen', '{{seen}}'), line('X-Sent', '{{sent}}')],
            });
        } finally {
            await marker.close();
        }

        const received = fixture.received.at(-1)?.headers;

        expect(fixture.received[0]?.headers['x-late']).toBe('late-secret-value');
        expect(received?.['x-seen']).toBeDefined();
        expect(received?.['x-seen']).not.toContain('late-secret-value');
        expect(received?.['x-sent']).toBeDefined();
        expect(received?.['x-sent']).not.toContain('late-secret-value');
    });

    it('keeps the answer when one of them fails, and tells the window why', async () => {
        const answer = await fixture.send({
            url: '{{baseUrl}}/echo',
            ...scripts('throw new Error("bad answer");'),
        });

        await settle();

        expect(answer.ok).toBe(true);
        expect(fixture.told.find((push) => push.phase === 'response')?.error?.message).toContain(
            'bad answer',
        );
    });

    /** The answer is the person's already; what went wrong with the scripts of it is for the log. */
    it('keeps the answer and writes down a chain of scripts that could not start', async () => {
        const approved = approvedScripts();

        await fixture.stop();
        fixture = await startSendFixture({
            ...approved,
            scripts: {
                ...approved.scripts,
                startChain: () => {
                    throw new Error('no worker to run them');
                },
            },
        });

        const answer = await fixture.send({ url: '{{baseUrl}}/echo', ...scripts('1;') });

        await settle();

        expect(answer.ok).toBe(true);
        expect(fixture.lines).toContainEqual([
            'error',
            'the scripts of an answer ended: Error: no worker to run them',
        ]);
    });

    it('gives a script no text of a body that is not text, and says so', async () => {
        await fixture.send({
            url: '{{baseUrl}}/binary',
            ...scripts('mandor.variables.set("t", String(mandor.response.text()));'),
        });
        await fixture.send({ url: '{{baseUrl}}/echo', headers: [line('X-T', '{{t}}')] });

        expect(fixture.received.at(-1)?.headers['x-t']).toBe('undefined');
        expect(fixture.told.find((push) => push.phase === 'response')?.logs).toContainEqual({
            level: 'warn',
            notice: 'response-body-unreadable',
        });
    });

    it('runs them without a body over the size in force, and whole once it is raised', async () => {
        const big = 'b'.repeat(2 * 1024 * 1024 + 1);
        const approved = approvedScripts();
        let maxBodyMb = 2;

        await fixture.stop();
        fixture = await startSendFixture(
            {
                ...approved,
                scripts: {
                    ...approved.scripts,
                    runLimits: () => runLimitsOf({ maxSeconds: 5, maxBodyMb }),
                },
            },
            {
                route: ({ url }, response) => {
                    if (url === '/huge') {
                        response.end(big);
                    }

                    return url === '/huge';
                },
            },
        );

        const request = {
            url: '{{baseUrl}}/huge',
            method: 'POST' as const,
            body: { type: 'text' as const, content: big },
            ...scripts(`
                mandor.variables.set('got', String(mandor.response.text()?.length));
                mandor.variables.set('sent', String(mandor.request.body?.length));
            `),
        };
        const read = () => ({ url: '{{baseUrl}}/echo?{{got}}-{{sent}}' });

        await fixture.send(request);
        await fixture.send(read());

        expect(fixture.received.at(-1)?.url).toBe('/echo?undefined-undefined');
        expect(fixture.told.find((push) => push.phase === 'response')?.logs).toEqual([
            { level: 'warn', notice: 'body-too-large', params: { limit: 2 * 1024 * 1024 } },
            { level: 'warn', notice: 'body-too-large', params: { limit: 2 * 1024 * 1024 } },
        ]);

        maxBodyMb = 5;
        await fixture.send(request);
        await fixture.send(read());

        const length = String(big.length);

        expect(fixture.received.at(-1)?.url).toBe(`/echo?${length}-${length}`);
    });

    it('tells the window what the scripts before a send said when they keep it from leaving', async () => {
        const sendId = crypto.randomUUID();

        await fixture.send(
            {
                url: '{{baseUrl}}/echo',
                ...scripts('mandor.variables.set("v", "1");', 'throw new Error("not yet");'),
            },
            { sendId },
        );

        expect(phasesOf(sendId)).toEqual(['before']);
        expect(fixture.told[0]?.error?.message).toContain('not yet');
    });

    it('runs none of them when the send skips its scripts, and still tells its marks', async () => {
        const sendId = crypto.randomUUID();

        await fixture.send(
            { url: '{{baseUrl}}/echo', ...scripts('mandor.variables.set("v", "1");') },
            { sendId, skipScripts: true },
        );
        await fixture.send({ url: '{{baseUrl}}/echo', headers: [line('X-V', '{{v}}')] });

        expect(fixture.received.at(-1)?.headers['x-v']).toBe('{{v}}');
        expect(phasesOf(sendId)).toEqual(['before']);
        expect(fixture.told[0]).toMatchObject({ logs: [], withheld: [], destinationMoved: false });
    });

    it('cuts a send that waits for them when it is cancelled, and sends nothing', async () => {
        const sendId = crypto.randomUUID();

        await fixture.send({
            url: '{{baseUrl}}/echo',
            ...scripts(`await mandor.sendRequest({ url: '${fixture.origin}/slow' });`),
        });
        // The script of the answer is on the network now, and stays there.
        await vi.waitFor(() => {
            expect(fixture.received).toHaveLength(2);
        });

        const waiting = fixture.send(
            { url: '{{baseUrl}}/echo', headers: [line('X-B', '1')] },
            { sendId },
        );

        fixture.inflight.get(sendId)?.abort();

        expect(await waiting).toMatchObject({ ok: false, error: { code: 'request-aborted' } });
        expect(fixture.received.filter(({ headers }) => headers['x-b'] !== undefined)).toEqual([]);
    });
});
