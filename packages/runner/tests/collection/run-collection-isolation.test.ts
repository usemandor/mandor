import { existsSync, readdirSync } from 'node:fs';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bodiesDir } from '@mandor/store-fs';

import { SECRET } from '../request/support/send-fixture.js';
import { startRunFixture, type RunFixture } from './support/run-fixture.js';

let fixture: RunFixture;

beforeEach(async () => {
    fixture = await startRunFixture();
    await fixture.file('orders/collection.yaml', 'name: Orders\norder: [login, list]\n');
    await fixture.request('orders/login', { name: 'Login', url: '{{baseUrl}}/login' });
    await fixture.request('orders/list', { name: 'List', url: '{{baseUrl}}/echo' });
});

afterEach(async () => {
    await fixture.stop();
});

function onResponse(source: string) {
    return { scripts: { onResponse: { source } } };
}

/** The big bodies the folders of the runs under `temp` hold right now. */
function spilledUnder(temp: string): string[] {
    return readdirSync(temp)
        .map((name) => bodiesDir(join(temp, name)))
        .flatMap((bodies) => (existsSync(bodies) ? readdirSync(bodies) : []));
}

describe('what a run keeps to itself', () => {
    it('carries the cookies a request set to the requests after it', async () => {
        await fixture.run({ path: 'orders' });

        expect(fixture.server.received.at(-1)?.headers.cookie).toBe('sid=abc');
    });

    it('never carries them into another run', async () => {
        await fixture.run({ path: 'orders' });
        await fixture.run({ path: 'orders/list' });

        expect(fixture.server.received.at(-1)?.headers.cookie).toBeUndefined();
    });

    /**
     * A run keeps no history, so nothing would ever take a big body out of the store of the
     * origin: it goes to a place of the run, where the scripts of its answer still read it.
     */
    it('keeps big bodies out of the store of the origin, and its scripts still read them', async () => {
        await fixture.request('orders/list', {
            name: 'List',
            url: '{{baseUrl}}/big',
            ...onResponse(
                "mandor.test('reads it', () => { if (mandor.response.text().length !== 1500000) throw new Error('short'); });",
            ),
        });

        const run = await fixture.run({ path: 'orders/list' });

        expect(run).toMatchObject({
            ok: true,
            value: { steps: [{ tests: [{ name: 'reads it', passed: true }] }] },
        });
        await expect(stat(bodiesDir(fixture.server.root))).rejects.toThrow();
    });

    /** A run of many big answers would fill the disk of a CI job: it holds one at a time. */
    it('lets the big body of a request go once the request is over', async () => {
        const temp = await mkdtemp(join(tmpdir(), 'mandor-run-temp-'));
        const held: string[][] = [];

        await fixture.request('orders/login', { name: 'Login', url: '{{baseUrl}}/big' });
        await fixture.request('orders/list', { name: 'List', url: '{{baseUrl}}/big' });
        vi.stubEnv('TMPDIR', temp);
        vi.stubEnv('TMP', temp);
        vi.stubEnv('TEMP', temp);

        try {
            const run = await fixture.run(
                { path: 'orders' },
                {
                    deps: {
                        onEvent: () => {
                            held.push(spilledUnder(temp));
                        },
                    },
                },
            );

            expect(run).toMatchObject({ ok: true, value: { passed: true } });
            expect(held.map((names) => names.length)).toEqual([0, 1, 0, 1]);
            expect(readdirSync(temp)).toEqual([]);
        } finally {
            vi.unstubAllEnvs();
            await rm(temp, { recursive: true, maxRetries: 10, force: true });
        }
    });
});

describe('the secrets of a run', () => {
    it('hides every secret of the environment in what it tells', async () => {
        await fixture.request('orders/list', {
            name: 'List',
            url: '{{baseUrl}}/echo',
            headers: [{ key: 'X-Token', value: '{{token}}', enabled: true }],
            ...onResponse(
                "mandor.test(mandor.response.json().headers['x-token'], () => { throw new Error(mandor.response.json().headers['x-token']); });",
            ),
        });

        const run = await fixture.run({ path: 'orders/list' });

        expect(fixture.server.received.at(-1)?.headers['x-token']).toBe(SECRET);
        expect(run.ok && run.value.steps[0]?.tests).toHaveLength(1);
        expect(JSON.stringify(run)).not.toContain(SECRET);
        expect(JSON.stringify(fixture.events)).not.toContain(SECRET);
    });
});
