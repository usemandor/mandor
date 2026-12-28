import { readdir, readFile } from 'node:fs/promises';

import { createSendableItem, GRAPHQL_REQUEST_ITEM_KIND, type SendableItem } from '@mandor/schema';
import { collectionDir } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { ArrivedBody } from '../../src/collection/send-loose.js';
import { SECRET } from '../request/support/send-fixture.js';
import { startRunFixture, type RunFixture, WORKSPACE } from './support/run-fixture.js';

const LARGE = 'x'.repeat(2 * 1_048_576);

let fixture: RunFixture;

beforeEach(async () => {
    fixture = await startRunFixture({
        route: (request, response) => {
            if (request.url !== '/large') {
                return false;
            }

            response.end(LARGE);

            return true;
        },
    });
});

afterEach(async () => {
    await fixture.stop();
});

function loose(url: string, headers: [string, string][] = []): SendableItem {
    const blank = createSendableItem({ kind: 'request', name: 'Loose' });

    return {
        ...blank,
        url,
        headers: headers.map(([key, value]) => ({ key, value, enabled: true })),
    };
}

/** The server by its other name: a host no environment names. */
function elsewhere(): string {
    return fixture.server.origin.replace('127.0.0.1', 'localhost');
}

async function textOf(body: ArrivedBody | undefined): Promise<string> {
    if (body === undefined) {
        return '';
    }

    return 'file' in body ? readFile(body.file, 'utf8') : Buffer.from(body.bytes).toString('utf8');
}

async function arrivedFrom(request: SendableItem): Promise<{ kind: string; text: string }> {
    let arrived: { kind: string; text: string } = { kind: 'none', text: '' };

    await fixture.loose({
        request,
        onBody: async (body) => {
            arrived = { kind: 'file' in body ? 'file' : 'bytes', text: await textOf(body) };
        },
    });

    return arrived;
}

/** Also what request-run and request-source do, which a run of a collection shares. */
describe('a request that is in no collection', () => {
    it('is sent against the environment and answers its step and response', async () => {
        const sent = await fixture.loose({ request: loose(`${fixture.server.origin}/echo`) });

        expect(sent.ok && sent.value.step).toMatchObject({ id: '', name: 'Loose', status: 200 });
        expect(sent.ok && sent.value.response?.status).toBe(200);
        expect(fixture.server.received).toHaveLength(1);
    });

    it('wears no method when it is a GraphQL request', async () => {
        const blank = createSendableItem({ kind: GRAPHQL_REQUEST_ITEM_KIND, name: 'Loose' });
        const request = { ...blank, url: `${fixture.server.origin}/echo` };
        const sent = await fixture.loose({
            request: {
                ...request,
                graphql: { query: '{ orders { id } }', variables: '' },
            } as SendableItem,
        });

        expect(sent.ok && sent.value.step).toMatchObject({ method: null, status: 200 });
        expect(fixture.server.received[0]?.method).toBe('POST');
    });

    it('writes nothing in the collections', async () => {
        await fixture.loose({ request: loose(`${fixture.server.origin}/echo`) });

        await expect(readdir(collectionDir(fixture.server.root, WORKSPACE))).rejects.toThrow();
    });

    it('names what nothing defines', async () => {
        const request = loose(`${fixture.server.origin}/echo?q={{nobody}}`);
        const sent = await fixture.loose({ request });

        expect(sent.ok && sent.value.step.undefinedVariables).toEqual(['nobody']);
    });

    it('says why none answered', async () => {
        const sent = await fixture.loose({ request: loose('http://127.0.0.1:1/') });

        expect(sent.ok && sent.value.step.error?.code).toBeDefined();
        expect(sent.ok && sent.value.response).toBeNull();
    });

    it('hands the body as it arrived, secrets included', async () => {
        const request = loose(`${fixture.server.origin}/echo`, [['X-Key', '{{token}}']]);
        const arrived = await arrivedFrom(request);

        expect(arrived.kind).toBe('bytes');
        expect(arrived.text).toContain(SECRET);
    });

    it('hands a body too large for memory as its file', async () => {
        const arrived = await arrivedFrom(loose(`${fixture.server.origin}/large`));

        expect(arrived.kind).toBe('file');
        expect(arrived.text).toHaveLength(LARGE.length);
    });

    it('refuses more values than a send may hold', async () => {
        const variables = Object.fromEntries(
            Array.from({ length: 2000 }, (_, index) => [`v${String(index)}`, 'x']),
        );
        const sent = await fixture.loose({
            request: loose(`${fixture.server.origin}/echo`),
            variables,
        });

        expect(sent.ok).toBe(false);
    });
});

describe('a url the call wrote', () => {
    const agent = { urlByCall: true };

    async function authorizationAt(url: string): Promise<string | undefined> {
        const request = loose(url, [['Authorization', 'Bearer {{token}}']]);

        await fixture.loose({ request }, agent);

        return fixture.server.received.at(-1)?.headers.authorization;
    }

    it('takes no secret to a host the workspace does not name', async () => {
        expect(await authorizationAt(`${elsewhere()}/echo`)).toBe('Bearer {{token}}');
    });

    it('takes it to the host an environment names', async () => {
        expect(await authorizationAt('{{baseUrl}}/echo')).toBe(`Bearer ${SECRET}`);
    });
});
