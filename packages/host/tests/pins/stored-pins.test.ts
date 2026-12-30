import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { pinsFile } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { presentPins, storedPins } from '../../src/pins/stored-pins.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-pins-'));
    await mkdir(join(root, 'workspaces/ws/collections/pagos'), { recursive: true });
    await mkdir(join(root, 'workspaces/ws/docs/guias'), { recursive: true });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function written(text: string): Promise<void> {
    await mkdir(dirname(pinsFile(root, 'ws')), { recursive: true });
    await writeFile(pinsFile(root, 'ws'), text, 'utf8');
}

describe('the pins of a workspace', () => {
    it('keeps of each list only what still reads as a key', async () => {
        await written('collections:\n  - pagos\n  - ../x\n  - 3\n  -\ndocs: guias\n');

        await expect(storedPins(root, 'ws')).resolves.toEqual({
            collections: ['pagos'],
            docs: [],
            models: [],
        });
    });

    it.each(['just words\n', '- pagos\n', '[\n', ''])(
        'has none for a file that says nothing: %j',
        async (text) => {
            await written(text);

            await expect(presentPins(root, 'ws')).resolves.toEqual({
                collections: [],
                docs: [],
                models: [],
            });
        },
    );

    it('leaves the file as it is while everything pinned is there', async () => {
        const text = '# mine\ncollections:\n  - pagos\ndocs:\n  - guias\n';

        await written(text);

        await expect(presentPins(root, 'ws')).resolves.toEqual({
            collections: ['pagos'],
            docs: ['guias'],
            models: [],
        });
        await expect(readFile(pinsFile(root, 'ws'), 'utf8')).resolves.toBe(text);
    });

    it('keeps a model and its folder pinned while their files are there', async () => {
        await mkdir(join(root, 'workspaces/ws/models/sales'), { recursive: true });
        await writeFile(join(root, 'workspaces/ws/models/sales/Order.model.yaml'), '', 'utf8');
        await written('models:\n  - sales\n  - Order.model.yaml\n  - Gone.model.yaml\n');

        await expect(presentPins(root, 'ws')).resolves.toEqual({
            collections: [],
            docs: [],
            models: ['sales', 'Order.model.yaml'],
        });
    });

    it('takes what is gone out of the file, each key against its own list', async () => {
        await written('collections:\n  - guias\n  - pagos\ndocs:\n  - pagos\n  - guias\n');

        await expect(presentPins(root, 'ws')).resolves.toEqual({
            collections: ['pagos'],
            docs: ['guias'],
            models: [],
        });
        await expect(storedPins(root, 'ws')).resolves.toEqual({
            collections: ['pagos'],
            docs: ['guias'],
            models: [],
        });
    });
});
