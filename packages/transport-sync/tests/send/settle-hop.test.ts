import { describe, expect, it } from 'vitest';
import { errors } from 'undici';

import { settleHop, type HopParts } from '../../src/send/settle-hop.js';
import { RawResponseHandler } from '../../src/send/response-handler.js';

function phases() {
    return {
        dnsMs: 0,
        connectMs: 0,
        tlsMs: 0,
        firstByteAt: 0,
        lastPhaseEndAt: 0,
        alpnProtocol: null,
        network: null,
    };
}

function agent(): HopParts['agent'] & { closed: () => boolean } {
    let closed = false;

    return {
        close: () => {
            closed = true;

            return Promise.resolve();
        },
        closed: () => closed,
    };
}

/** A dispatcher whose close fails the way the given error says. */
function failingAgent(error: Error): HopParts['agent'] {
    return { close: () => Promise.reject(error) };
}

function reader(outcome: 'ok' | 'broken'): HopParts['reader'] {
    return {
        finish: () =>
            outcome === 'ok'
                ? Promise.resolve({
                      body: { kind: 'inline', bytes: Buffer.from('ok') },
                      sizes: { transferredBytes: 2, bodyBytes: 2, decoded: true },
                  })
                : Promise.reject(new Error('the body was broken')),
    };
}

const request = { method: 'GET', url: 'http://a.test/', headers: [] };

describe('settleHop', () => {
    it('answers with the response of the hop and closes the dispatcher', async () => {
        const hop = agent();
        const handler = new RawResponseHandler();

        handler.onResponseStart({ rawHeaders: [] }, 200, [], 'OK');

        const outcome = await settleHop(
            { agent: hop, reader: reader('ok'), handler, phases: phases() },
            request,
        );

        expect(outcome.response.status).toBe(200);
        expect(hop.closed()).toBe(true);
    });

    it('throws what arrived with the error when the hop died past its head', async () => {
        const hop = agent();
        const handler = new RawResponseHandler();

        handler.onResponseStart({ rawHeaders: [] }, 200, [], 'OK');

        await expect(
            settleHop(
                { agent: hop, reader: reader('ok'), handler, phases: phases() },
                request,
                new Error('socket died'),
            ),
        ).rejects.toMatchObject({
            why: { message: 'socket died' },
            response: { status: 200, sizes: { bodyBytes: 2 } },
        });
        expect(hop.closed()).toBe(true);
    });

    it('keeps nothing of a hop that died after an interim head alone', async () => {
        const handler = new RawResponseHandler();
        const died = new Error('socket died');

        handler.onResponseStart({ rawHeaders: [] }, 103, [], 'Early Hints');

        await expect(
            settleHop(
                { agent: agent(), reader: reader('ok'), handler, phases: phases() },
                request,
                died,
            ),
        ).rejects.toBe(died);
    });

    it('keeps the failure of a body that could not be read', async () => {
        const handler = new RawResponseHandler();

        handler.onResponseStart({ rawHeaders: [] }, 200, [], 'OK');

        await expect(
            settleHop(
                { agent: agent(), reader: reader('broken'), handler, phases: phases() },
                request,
            ),
        ).rejects.toThrow('the body was broken');
    });

    it('fails when the response ended without a head', async () => {
        const hop = agent();

        await expect(
            settleHop(
                {
                    agent: hop,
                    reader: undefined,
                    handler: new RawResponseHandler(),
                    phases: phases(),
                },
                request,
            ),
        ).rejects.toThrow('the response ended without a head');
        expect(hop.closed()).toBe(true);
    });

    it('keeps the error of the hop when its dispatcher was already torn down', async () => {
        await expect(
            settleHop(
                {
                    agent: failingAgent(new errors.ClientDestroyedError()),
                    reader: undefined,
                    handler: new RawResponseHandler(),
                    phases: phases(),
                },
                request,
                new Error('cancelled while dialing'),
            ),
        ).rejects.toThrow('cancelled while dialing');
    });

    it('lets out a close that failed for another cause', async () => {
        await expect(
            settleHop(
                {
                    agent: failingAgent(new Error('the close broke')),
                    reader: undefined,
                    handler: new RawResponseHandler(),
                    phases: phases(),
                },
                request,
                new Error('socket died'),
            ),
        ).rejects.toThrow('the close broke');
    });
});
