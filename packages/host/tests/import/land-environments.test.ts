import { createEnvironment } from '@mandor/schema';
import { listEnvironments, writeEnvironment } from '@mandor/store-fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tempRepo } from '../repo/support/temp-repo.js';
import { deskOf, documentText, environment, seedShop, type Desk } from './support/landing.js';

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const repo = tempRepo();

let desk: Desk;

beforeEach(async () => {
    await seedShop(repo.root());
    desk = deskOf(repo.root());
});

/** The environments of the shop, each with the values of its variables. */
async function environments(): Promise<Record<string, string[]>> {
    const { environments: standing } = await listEnvironments(repo.root(), 'shop');

    return Object.fromEntries(
        standing.map(({ name, variables }) => [name, variables.map(({ value }) => value)]),
    );
}

describe('the environments of the documents that go into a workspace that stands', () => {
    it('brings with a collection its environments, once for all the documents that say the same', async () => {
        const said = { base: 'https://a.test' };

        await desk.add({
            'a.json': documentText('One', ['https://a.test'], [environment('One', 'Prod', said)]),
            'b.json': documentText('Two', ['https://a.test'], [environment('Two', 'Prod', said)]),
            'c.json': documentText('Red', [], [environment('Red', 'Prod', { base: 'red' })]),
        });

        await expect(desk.start()).resolves.toMatchObject([
            { state: 'done', written: { done: 3, total: 3 } },
            { state: 'done', written: { done: 2, total: 2 } },
            { state: 'done', written: { done: 2, total: 2 } },
        ]);
        await expect(environments()).resolves.toEqual({
            Prod: ['https://a.test'],
            'Prod (Red)': ['red'],
        });
    });

    it('leaves the environment of a person as it is, and updates its own', async () => {
        const mine = createEnvironment({ id: 'prod', name: 'Prod' });
        const variable = { name: 'base', value: 'mine', enabled: true, secret: false };

        await writeEnvironment(repo.root(), 'shop', { ...mine, variables: [variable] });
        await desk.add({
            'a.json': documentText('One', [], [environment('One', 'Prod', { base: 'a' })]),
        });
        await desk.start();
        await desk.add({
            'b.json': documentText(
                'One',
                [],
                [environment('One', 'Prod', { base: 'b', more: 'c' })],
            ),
        });
        await desk.start('update');

        await expect(environments()).resolves.toEqual({ Prod: ['mine'], 'Prod (One)': ['a', 'c'] });
    });

    it('brings what leans on the workspace where the document wrote its environment', async () => {
        const origin = { kind: 'postman', sourceId: 'One' } as const;
        const written = createEnvironment({ id: 'prod', name: 'Prod' });
        const { resources } = JSON.parse(documentText('One')) as { resources: unknown[] };
        const leaning = [...resources, environment('One', 'Prod', { base: 'b' })];

        await writeEnvironment(repo.root(), 'shop', { ...written, origin });
        await desk.add({
            'a.json': JSON.stringify({ document: { name: 'One' }, resources, leaning }),
        });
        await desk.start();

        await expect(environments()).resolves.toEqual({ Prod: ['b'] });
    });
});
