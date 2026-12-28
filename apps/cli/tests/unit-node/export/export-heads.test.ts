import { createEnvironment } from '@mandor/schema';
import { writeDefaultEnvironment, writeEnvironment, writeItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { exportFiles } from '../../../src/export/export-files.js';
import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { EVERY, targetOf } from '../support/export-seed.js';

let fixture: CliFixture;

/** A base that only names a variable of an environment, in a workspace with no default one. */
beforeEach(async () => {
    fixture = await startCliFixture();
    await writeEnvironment(
        fixture.root,
        WORKSPACE,
        createEnvironment({
            id: 'local',
            name: 'Local',
            variables: [
                {
                    name: 'authUrl',
                    value: 'https://auth.orders.test',
                    enabled: true,
                    secret: false,
                },
            ],
        }),
    );
    await writeDefaultEnvironment(fixture.root, WORKSPACE, null);
    await fixture.file(
        'orders/collection.yaml',
        'name: Orders\nvariables:\n    - { name: baseUrl, value: "{{authUrl}}", enabled: true, secret: false }\n',
    );
    await request('list', '{{baseUrl}}/orders');
});

afterEach(async () => {
    await fixture.stop();
});

async function request(id: string, url: string): Promise<void> {
    await writeItem(fixture.root, WORKSPACE, `orders/${id}`, {
        kind: 'request',
        name: id,
        tags: [],
        body: { method: 'GET', url, query: [], headers: [] },
    });
}

async function exported(envs: string[] = []) {
    const target = await targetOf(fixture, 'Payments/Orders');
    const { files, unwritten } = await exportFiles(target, {
        ...EVERY,
        format: 'openapi',
        variables: 'resolve',
        envs,
    });

    return { text: files.map(({ text }) => text).join(''), unwritten };
}

describe('the names told as left, when a url starts with a variable', () => {
    it.each([[[]], [['Local']]])(
        'are none for a base the servers resolve, with %j named',
        async (envs) => {
            const { text, unwritten } = await exported(envs);

            expect(text).toContain('url: https://auth.orders.test');
            expect(unwritten).toEqual([]);
        },
    );

    it('are the ones no environment, collection or global gives a value', async () => {
        await request('health', '{{nowhere}}/health');

        await expect(exported()).resolves.toMatchObject({ unwritten: ['nowhere'] });
    });
});
