import { rm } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { AuthConfig } from '@mandor/schema';

import { memoryTokenStore } from '../../src/auth/oauth/token-store.js';
import { resolvedRequestOf, resolveRequest } from '../../src/request/resolve-request.js';
import {
    DIRECT_NETWORK,
    direct,
    line,
    placeOf,
    repoWithEnvironment,
    sendInput,
} from './support/resolve-fixture.js';

let root: string;

beforeEach(async () => {
    root = await repoWithEnvironment();
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

const COOKIE_KEY: AuthConfig = { type: 'apikey', name: 'sid', value: 'abc', in: 'cookie' };

describe('the cookie an API key rides in', () => {
    it('goes in a Cookie header of its own when the request wrote none', async () => {
        const result = await resolveRequest(
            placeOf(root),
            sendInput({ url: 'http://a.test/', auth: COOKIE_KEY }),
            direct(),
        );

        expect(result).toMatchObject({ ok: true, value: { headers: [['Cookie', 'sid=abc']] } });
    });

    it('joins the Cookie header the request wrote, in one header, whatever its case', async () => {
        const result = await resolveRequest(
            placeOf(root),
            sendInput({
                url: 'http://a.test/',
                headers: [line('X-Team', 'a'), line('cookie', 'mine=1')],
                auth: COOKIE_KEY,
            }),
            direct(),
        );

        expect(result).toMatchObject({
            ok: true,
            value: {
                headers: [
                    ['X-Team', 'a'],
                    ['Cookie', 'mine=1; sid=abc'],
                ],
            },
        });
    });

    it('joins every Cookie header the request wrote, and no empty one', async () => {
        const result = await resolveRequest(
            placeOf(root),
            sendInput({
                url: 'http://a.test/',
                headers: [line('Cookie', 'a=1'), line('Cookie', ''), line('cookie', 'b=2')],
                auth: COOKIE_KEY,
            }),
            direct(),
        );

        expect(result).toMatchObject({
            ok: true,
            value: { headers: [['Cookie', 'a=1; b=2; sid=abc']] },
        });
    });
});

describe('the auth of a request that is not a send', () => {
    const bearer: AuthConfig = { type: 'bearer', token: 'abc' };

    function resolve(auth: 'apply' | 'skip') {
        return resolvedRequestOf(
            placeOf(root),
            sendInput({ url: 'http://a.test/', auth: bearer }),
            {
                auth,
                tokens: 'fetch',
                networkFor: DIRECT_NETWORK,
                oauth: { store: memoryTokenStore() },
            },
        );
    }

    /** A question about the url alone must not ask for a token, nor carry a credential. */
    it('leaves the auth out when the caller asks for the url alone', async () => {
        expect(await resolve('skip')).toMatchObject({ ok: true, value: { headers: [] } });
        expect(await resolve('apply')).toMatchObject({
            ok: true,
            value: { headers: [['Authorization', 'Bearer abc']] },
        });
    });
});

describe('an API key in a subprotocol', () => {
    it('refuses an http request: a subprotocol is a WebSocket thing', async () => {
        const result = await resolveRequest(
            placeOf(root),
            sendInput({
                url: 'http://a.test/',
                auth: { type: 'apikey', name: 'key', value: 'abc', in: 'subprotocol' },
            }),
            direct(),
        );

        expect(result).toEqual({
            ok: false,
            error: {
                code: 'bad-request',
                message: 'a subprotocol does not apply to an http request',
            },
        });
    });
});
