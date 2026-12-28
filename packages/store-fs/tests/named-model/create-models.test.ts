import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createModel, createModels } from '../../src/named-model/create-model.js';
import { readModelTree } from '../../src/named-model/model-arrangement.js';
import { readModelSchemas } from '../../src/named-model/read-model.js';

const WS = 'w1';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-models-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function names(): Promise<string[]> {
    return [...(await readModelSchemas(root, WS)).keys()].toSorted();
}

describe('many models made at once', () => {
    it('are all written, or none when a name is taken or written twice', async () => {
        await createModel(root, WS, { name: 'Order' });

        for (const name of ['order', 'Cart']) {
            await expect(createModels(root, WS, [{ name: 'Cart' }, { name }])).rejects.toThrow(
                name,
            );
        }

        await expect(names()).resolves.toEqual(['Order']);
        await createModels(root, WS, [{ name: 'Cart' }, { name: 'Line' }]);
        await expect(names()).resolves.toEqual(['Cart', 'Line', 'Order']);
    });

    it('leaves none behind when one cannot be written', async () => {
        const models = [{ name: 'Cart' }, { name: 'Line', folder: 'gone' }];

        await expect(createModels(root, WS, models)).rejects.toThrow();
        await expect(names()).resolves.toEqual([]);
    });

    it('go at the end of a folder somebody ordered, in the order sent', async () => {
        const at = join(root, 'workspaces', WS, 'models');

        await mkdir(at, { recursive: true });
        await writeFile(join(at, 'models.yaml'), 'order:\n  - Zeta.model.yaml\n');
        await createModel(root, WS, { name: 'Zeta' });
        await createModels(root, WS, [{ name: 'Beta' }, { name: 'Alfa' }]);

        const tree = await readModelTree(root, WS);

        expect(tree.map(({ title }) => title)).toEqual(['Zeta', 'Beta', 'Alfa']);
    });
});
