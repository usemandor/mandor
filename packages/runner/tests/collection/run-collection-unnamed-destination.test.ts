import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createEnvironment } from '@mandor/schema';
import { writeEnvironment, writeGlobals } from '@mandor/store-fs';

import { startRunFixture, type RunFixture, WORKSPACE } from './support/run-fixture.js';

let fixture: RunFixture;

/** The server by its other name: the same machine, a host no environment names. */
function elsewhere(): string {
    return fixture.server.origin.replace('127.0.0.1', 'localhost');
}

const BEARER = [{ key: 'Authorization', value: 'Bearer {{token}}', enabled: true }];
const GIVEN = { token: 'given-by-an-agent' };

beforeEach(async () => {
    fixture = await startRunFixture();
    await fixture.file('orders/collection.yaml', 'name: Orders\norder: [list]\n');
});

afterEach(async () => {
    await fixture.stop();
});

async function sentWith(url: string, variables: Record<string, string> = GIVEN) {
    await fixture.request('orders/list', { name: 'List', url, headers: BEARER });
    await fixture.run({ path: 'orders/list', environmentId: null, variables });

    return fixture.server.received.at(-1)?.headers.authorization;
}

describe('a secret handed to a send with no environment', () => {
    it('stays when the variables of the call move the destination', async () => {
        const sent = await sentWith('{{baseUrl}}/echo', { ...GIVEN, baseUrl: elsewhere() });

        expect(sent).toBe('Bearer {{token}}');
    });

    it('is named among the secrets the run withheld', async () => {
        await fixture.request('orders/list', {
            name: 'List',
            url: `${elsewhere()}/echo`,
            headers: BEARER,
        });

        const run = await fixture.run({
            path: 'orders/list',
            environmentId: null,
            variables: GIVEN,
        });

        expect(run.ok && run.value.steps[0]?.secretsWithheld).toEqual(['token']);
    });

    it('stays when the url written in the request is one no environment names', async () => {
        expect(await sentWith(`${elsewhere()}/echo`)).toBe('Bearer {{token}}');
    });

    it('goes to a url an environment names', async () => {
        expect(await sentWith(`${fixture.server.origin}/echo`)).toBe('Bearer given-by-an-agent');
    });

    it('goes to a host an environment names through a variable of the url', async () => {
        const host = new URL(elsewhere()).host;

        await writeEnvironment(
            fixture.server.root,
            WORKSPACE,
            createEnvironment({
                id: 'staging',
                name: 'Staging',
                variables: [{ name: 'apiHost', value: host, enabled: true, secret: false }],
            }),
        );
        await fixture.request('orders/list', {
            name: 'List',
            url: 'http://{{apiHost}}/echo',
            headers: BEARER,
        });
        await fixture.run({ path: 'orders/list', environmentId: 'staging', variables: GIVEN });

        expect(fixture.server.received.at(-1)?.headers.authorization).toBe(
            'Bearer given-by-an-agent',
        );
    });

    it('goes to a url a global names', async () => {
        await writeGlobals(fixture.server.root, {
            variables: [{ name: 'api', value: elsewhere(), enabled: true, secret: false }],
        });

        expect(await sentWith(`${elsewhere()}/echo`)).toBe('Bearer given-by-an-agent');
    });

    it('leaves a value under a name no environment marks as it is', async () => {
        await fixture.request('orders/list', {
            name: 'List',
            url: `${elsewhere()}/echo`,
            headers: [{ key: 'X-Trace', value: '{{trace}}', enabled: true }],
        });
        await fixture.run({
            path: 'orders/list',
            environmentId: null,
            variables: { trace: 'abc' },
        });

        expect(fixture.server.received.at(-1)?.headers['x-trace']).toBe('abc');
    });

    it('is hidden from what the run tells', async () => {
        await fixture.request('orders/list', {
            name: 'List',
            url: `${fixture.server.origin}/echo`,
            headers: BEARER,
        });

        const run = await fixture.run({
            path: 'orders/list',
            environmentId: null,
            variables: GIVEN,
        });

        expect(JSON.stringify([run, fixture.events])).not.toContain(GIVEN.token);
    });
});
