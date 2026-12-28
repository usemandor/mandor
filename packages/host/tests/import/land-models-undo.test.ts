import { commitPaths, undoChange } from '@mandor/git';
import { createModel, readModelSchemas } from '@mandor/store-fs';
import { describe, expect, it, vi } from 'vitest';

import { tempRepo } from '../repo/support/temp-repo.js';
import { calledModel, deskOf, documentText, seedShop } from './support/landing.js';

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const repo = tempRepo();

describe('taking back an import', () => {
    it('takes away the models it brought and leaves the ones that were there', async () => {
        await seedShop(repo.root());
        await createModel(repo.root(), 'shop', { name: 'Pet', schema: '{"type":"object"}' });
        await commitPaths(repo.root(), ['.'], 'mine');

        const desk = deskOf(repo.root());
        const owner = calledModel('Pets', 'Owner', { type: 'string' }).filter(
            ({ place }) => place === 'model',
        );
        const brought = [...calledModel('Pets', 'Pet', { type: 'object' }), ...owner];

        await desk.add({ 'pets.json': documentText('Pets', [], brought) });
        await desk.start();
        await vi.waitFor(
            async () => {
                await expect(repo.dirty()).resolves.toBe('');
            },
            { timeout: 20_000, interval: 50 },
        );

        const landed = await readModelSchemas(repo.root(), 'shop');
        const undone = await undoChange(repo.root(), 'HEAD', {});
        const left = await readModelSchemas(repo.root(), 'shop');

        expect([...landed.keys()].sort()).toEqual(['Owner', 'Pet']);
        expect(undone.status).toBe('done');
        expect([...left.keys()]).toEqual(['Pet']);
    });
});
