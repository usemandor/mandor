import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    BIG,
    SECRET,
    startSendFixture,
    type Route,
    type SendFixture,
} from './support/send-fixture.js';

let fixture: SendFixture;

beforeEach(async () => {
    fixture = await startSendFixture();
});

afterEach(async () => {
    await fixture.stop();
});

describe('a send that does not end in a response', () => {
    /** Going direct instead would skip the proxy of a network that demanded it, in silence. */
    it('answers network-proxy, and sends nothing, when the proxy is one requests do not speak', async () => {
        await fixture.stop();
        fixture = await startSendFixture(undefined, {
            network: { proxy: { url: 'socks4://127.0.0.1:1' }, tls: {} },
        });

        const answer = await fixture.send({ url: '{{baseUrl}}/echo' });

        expect(answer).toMatchObject({ ok: false, error: { code: 'network-proxy' } });
        expect(fixture.received).toEqual([]);
    });

    it('refuses a variable in the authority of the url as a bad request', async () => {
        const answer = await fixture.send({ url: 'http://{{baseUrl}}/x' });

        expect(answer).toMatchObject({ ok: false, error: { code: 'bad-request' } });
    });

    it('sends a variable nobody defined as the text it was written', async () => {
        const answer = await fixture.send({ url: '{{baseUrl}}/{{missing}}' });

        expect(answer).toMatchObject({ ok: true });
        expect(fixture.sends[0]?.url).toContain('missing');
    });

    it('answers request-aborted when the send is cut while waiting', async () => {
        const sendId = crypto.randomUUID();
        const pending = fixture.send({ url: '{{baseUrl}}/slow' }, { sendId });

        await vi.waitFor(() => {
            expect(fixture.received.length).toBe(1);
        });
        fixture.inflight.get(sendId)?.abort();

        expect(await pending).toMatchObject({ ok: false, error: { code: 'request-aborted' } });
    });

    it('answers request-timeout when the server takes longer than the settings allow', async () => {
        const answer = await fixture.send({
            url: '{{baseUrl}}/slow',
            settings: { timeoutMs: 150, followRedirects: true, maxRedirects: 5, validateTls: true },
        });

        expect(answer).toMatchObject({ ok: false, error: { code: 'request-timeout' } });
    });

    it('answers request-unreachable when nobody listens', async () => {
        const answer = await fixture.send({ url: 'http://127.0.0.1:1/x' });

        expect(answer).toMatchObject({ ok: false, error: { code: 'request-unreachable' } });
    });

    it('answers request-file when the body names a file that is not there', async () => {
        const answer = await fixture.send({
            url: '{{baseUrl}}/echo',
            method: 'POST',
            body: { type: 'binary', file: 'missing.bin' },
        });

        expect(answer).toMatchObject({ ok: false, error: { code: 'request-file' } });
    });
});

/** The server reads the whole request and then drops the connection without a word. */
const CUTS: Route = (request, response) => {
    if (request.url !== '/cut') {
        return false;
    }

    response.destroy();

    return true;
};

const SHORT = { timeoutMs: 150, followRedirects: true, maxRedirects: 5, validateTls: true };

describe('a send cut after the server read it', () => {
    beforeEach(async () => {
        await fixture.stop();
        fixture = await startSendFixture(undefined, { route: CUTS });
    });

    it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
        'says a %s may have been applied, for it wrote',
        async (method) => {
            const answer = await fixture.send({
                url: '{{baseUrl}}/cut',
                method,
                body: { type: 'json', content: '{}' },
            });

            expect(answer).toMatchObject({ ok: false, error: { code: 'request-closed-unsure' } });
            expect(fixture.received).toHaveLength(1);
        },
    );

    it.each(['GET', 'HEAD', 'OPTIONS'])('says no more than a cut for a %s', async (method) => {
        const answer = await fixture.send({ url: '{{baseUrl}}/cut', method });

        expect(answer).toMatchObject({ ok: false, error: { code: 'request-closed' } });
    });

    it('says a mutation may have been applied', async () => {
        const answer = await fixture.sendGraphql({
            url: '{{baseUrl}}/cut',
            graphql: { query: 'mutation Save { save }', variables: '' },
        });

        expect(answer).toMatchObject({ ok: false, error: { code: 'request-closed-unsure' } });
    });

    it('says no more than a cut for a query, which sends by POST and writes nothing', async () => {
        const answer = await fixture.sendGraphql({
            url: '{{baseUrl}}/cut',
            graphql: { query: 'query Hero { hero }', variables: '' },
        });

        expect(answer).toMatchObject({ ok: false, error: { code: 'request-closed' } });
    });
});

describe('a send that ran out of time after it connected', () => {
    it('says a POST may have been applied', async () => {
        const answer = await fixture.send({
            url: '{{baseUrl}}/slow',
            method: 'POST',
            body: { type: 'json', content: '{}' },
            settings: SHORT,
        });

        expect(answer).toMatchObject({ ok: false, error: { code: 'request-timeout-unsure' } });
    });

    it('says no more than a timeout for a GET', async () => {
        const answer = await fixture.send({ url: '{{baseUrl}}/slow', settings: SHORT });

        expect(answer).toMatchObject({ ok: false, error: { code: 'request-timeout' } });
    });
});

describe('a send cut once the head of the response had arrived', () => {
    it('keeps what came of the response beside the error, marked as not whole', async () => {
        const answer = await fixture.send({ url: '{{baseUrl}}/partial' });

        expect(answer).toMatchObject({
            ok: false,
            error: { code: 'request-closed' },
            response: {
                status: 200,
                body: { kind: 'inline', encoding: 'utf8', text: `${SECRET} then` },
                incomplete: true,
            },
        });
    });

    it('leaves a big one on disk', async () => {
        const answer = await fixture.send({ url: '{{baseUrl}}/partial-big' });

        expect(answer).toMatchObject({
            ok: false,
            response: { body: { kind: 'stored', bytes: BIG.byteLength }, incomplete: true },
        });
    });

    it('brings no response when the head never came', async () => {
        const answer = await fixture.send({ url: 'http://127.0.0.1:1/x' });

        expect(answer).not.toHaveProperty('response');
    });
});
