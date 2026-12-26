import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createRequestItem, type HttpResponse } from '@mandor/schema';

import { environmentScope } from '../../src/environment/environment-scope.js';
import { noEffects } from '../../src/request/apply-script-effects.js';
import { responsesInFlight } from '../../src/request/responses-in-flight.js';
import { scriptsOnResponse } from '../../src/request/response-scripts.js';
import { scriptPlaceOf } from '../../src/script/script-place.js';
import type { SentRequest } from '../../src/request/send-event.js';
import {
    DIRECT_NETWORK,
    placeOf,
    repoWithEnvironment,
    sendInput,
} from './support/resolve-fixture.js';
import { startSendFixture, type SendFixture } from './support/send-fixture.js';
import { spiedScripts } from './support/spied-scripts.js';

const ANSWER: HttpResponse = {
    status: 200,
    statusText: 'OK',
    httpVersion: '1.1',
    headers: [],
    body: null,
    sizes: { transferredBytes: 0, bodyBytes: 0, decoded: true },
    timings: { dnsMs: 0, connectMs: 0, tlsMs: 0, firstByteMs: 0, totalMs: 0, viaProxy: false },
    redirects: [],
    cookies: [],
};

const SCRIPT = { scripts: { onResponse: { source: '1;' } } };

let fixture: SendFixture | undefined;
let root: string;

beforeEach(async () => {
    root = await repoWithEnvironment();
});

afterEach(async () => {
    await fixture?.stop();
    fixture = undefined;
    await rm(root, { recursive: true, force: true });
});

/** What the script of an answer is given of the request, when the answer comes with `sent`. */
async function requestSeenWith(sent: SentRequest | undefined) {
    const spied = spiedScripts();
    const place = placeOf(root);
    const input = sendInput({});
    const base = { ...createRequestItem({ name: 'Echo' }), ...SCRIPT };
    const guard = {
        scope: await environmentScope(place, input.workspaceId, input.environmentId, null),
        script: {},
        base,
        applied: noEffects(base),
    };

    await scriptsOnResponse(
        {
            ...spied,
            logger: { log: () => undefined },
            networkFor: DIRECT_NETWORK,
            inFlight: responsesInFlight(),
        },
        {
            place: await scriptPlaceOf(place, input),
            generation: 0,
            signal: new AbortController().signal,
        },
        { guard, sent, response: ANSWER, body: { text: '' } },
    );

    return spied.runs.at(0)?.snapshot.request;
}

function sentOf(url: string, bytes?: Uint8Array): SentRequest {
    return { method: 'GET', url, headers: [], bytes };
}

describe('the request a script of an answer is given', () => {
    it('is the one that left, with its query read from the url', async () => {
        expect(await requestSeenWith(sentOf('http://a.test/x?page=2'))).toEqual({
            url: 'http://a.test/x?page=2',
            method: 'GET',
            headers: [],
            query: [{ name: 'page', value: '2' }],
        });
    });

    it('has no query when what left names no url it could read it from', async () => {
        expect(await requestSeenWith(sentOf('not a url?page=2'))).toMatchObject({
            url: 'not a url?page=2',
            query: [],
        });
    });

    it('is no request at all when nothing is known of what left', async () => {
        expect(await requestSeenWith(undefined)).toBeUndefined();
    });
});

describe('the body of the request a script of an answer is given', () => {
    async function bodySeenAfterSending(request: Parameters<SendFixture['send']>[0]) {
        const spied = spiedScripts();

        fixture = await startSendFixture(spied);
        await writeFile(join(fixture.root, 'blob.bin'), Buffer.from([0xff, 0xfe, 0x00, 0x80]));
        await fixture.send({ url: '{{baseUrl}}/echo', method: 'POST', ...SCRIPT, ...request });
        // A send that runs no script waits for the scripts of the answer before it.
        await fixture.send({ url: '{{baseUrl}}/echo' }, { skipScripts: true });

        return spied.runs.at(0)?.snapshot.request?.body;
    }

    it('is its text when the bytes that left are text', async () => {
        expect(await bodySeenAfterSending({ body: { type: 'text', content: 'hi' } })).toEqual({
            type: 'text',
            text: 'hi',
        });
    });

    it('has no text when the bytes that left are not text', async () => {
        expect(await bodySeenAfterSending({ body: { type: 'binary', file: 'blob.bin' } })).toEqual({
            type: 'binary',
            text: '',
        });
    });
});
