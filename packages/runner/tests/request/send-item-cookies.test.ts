import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { CookieJars } from '../../src/cookies/cookie-jars.js';
import { memoryCookieJars } from '../../src/cookies/memory-cookie-jars.js';
import { startSendFixture, type SendFixture } from './support/send-fixture.js';

let fixture: SendFixture;

beforeEach(async () => {
    fixture = await startSendFixture();
});

afterEach(async () => {
    await fixture.stop();
});

/** Jars that lend a session as usual and fail to keep it with `reason` when the send ends. */
function unkeptJars(reason: unknown): CookieJars {
    const jars = memoryCookieJars();

    return {
        session: async (place) => ({
            ...(await jars.session(place)),
            // A rejection that is not an Error is what a jar of someone else's code may throw.
            finish: () =>
                Promise.resolve().then(() => {
                    throw reason;
                }),
        }),
    };
}

describe('sending with the cookie jar of the environment', () => {
    it('carries the cookie a login sets to the hop that follows it', async () => {
        await fixture.send({ url: '{{baseUrl}}/login' });

        expect(fixture.received.map((one) => one.headers.cookie)).toEqual([undefined, 'sid=abc']);
    });

    it('sends the cookie the jar kept in the next send of the same environment', async () => {
        await fixture.send({ url: '{{baseUrl}}/login' });
        await fixture.send({ url: '{{baseUrl}}/echo' });

        expect(fixture.received.at(-1)?.headers.cookie).toBe('sid=abc');
    });

    it('joins the cookie written by hand with the jar in one header', async () => {
        await fixture.send({ url: '{{baseUrl}}/login' });
        await fixture.send({
            url: '{{baseUrl}}/echo',
            headers: [{ key: 'Cookie', value: 'mine=1', enabled: true }],
        });

        expect(fixture.received.at(-1)?.headers.cookie).toBe('mine=1; sid=abc');
    });

    /** The answer arrived: a jar that cannot be kept costs the next send its cookies, not this one. */
    it.each([
        [new Error('disk full'), 'cookies: disk full'],
        ['gone', 'cookies: not kept'],
    ])('answers the response even when the jar cannot be kept (%s)', async (reason, warned) => {
        await fixture.stop();
        fixture = await startSendFixture(undefined, { cookieJars: unkeptJars(reason) });

        const answer = await fixture.send({ url: '{{baseUrl}}/login' });

        expect(answer).toMatchObject({ ok: true, value: { status: 200 } });
        expect(fixture.lines).toContainEqual(['warn', warned]);
    });

    it('shows the history the Cookie the first hop left with', async () => {
        await fixture.send({ url: '{{baseUrl}}/login' });

        await fixture.send({ url: '{{baseUrl}}/echo' });

        expect(fixture.sends.at(-1)?.headers).toContainEqual(['Cookie', 'sid=abc']);
    });

    it('gives a cookie back with the bytes of its server, and shows it as text', async () => {
        await fixture.stop();
        fixture = await startSendFixture(undefined, {
            route: (request, response) => {
                if (request.url !== '/named') {
                    return false;
                }

                // Node writes a head with no body one byte a character.
                response.writeHead(204, {
                    'set-cookie': Buffer.from('name=ñ😀').toString('latin1'),
                });
                response.end();

                return true;
            },
        });

        await fixture.send({ url: '{{baseUrl}}/named' });
        await fixture.send({ url: '{{baseUrl}}/echo' });

        expect(fixture.received.at(-1)?.headers.cookie).toBe(
            Buffer.from('name=ñ😀').toString('latin1'),
        );
        expect(fixture.sends.at(-1)?.headers).toContainEqual(['Cookie', 'name=ñ😀']);
    });

    it('leaves the jar out of a send whose request does, and carries it again in the next', async () => {
        await fixture.send({ url: '{{baseUrl}}/login' });
        await fixture.send({ url: '{{baseUrl}}/echo', settings: { useCookieJar: false } });
        await fixture.send({ url: '{{baseUrl}}/echo' });

        expect(fixture.received.slice(2).map((one) => one.headers.cookie)).toEqual([
            undefined,
            'sid=abc',
        ]);
    });

    it('keeps no cookie of an answer whose request leaves the jar out', async () => {
        await fixture.send({ url: '{{baseUrl}}/login', settings: { useCookieJar: false } });
        await fixture.send({ url: '{{baseUrl}}/echo' });

        expect(fixture.received.map((one) => one.headers.cookie)).toEqual([
            undefined,
            undefined,
            undefined,
        ]);
    });
});
