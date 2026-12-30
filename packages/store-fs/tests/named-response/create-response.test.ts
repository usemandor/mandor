import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { componentFileName } from '../../src/named-model/component.js';
import { createComponent } from '../../src/named-model/create-component.js';
import { createModel } from '../../src/named-model/create-model.js';
import { readModelTree } from '../../src/named-model/model-arrangement.js';
import { addResponseFile, createResponses } from '../../src/named-response/create-response.js';
import { modelsWorkspace } from '../named-model/models-workspace.js';

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

beforeEach(async () => {
    workspace = await modelsWorkspace();
});

afterEach(async () => {
    await workspace.dispose();
});

describe('a new shared response', () => {
    it('is filed with the models, with no key for what was not said', async () => {
        const { root, read } = workspace;

        await createResponses(root, 'w1', [{ name: 'NotFound', status: '404', headers: [] }]);
        await createResponses(root, 'w1', [{ name: 'Ok', description: '' }]);

        expect(await read('models/NotFound.response.yaml')).toBe('status: "404"\n');
        expect(await read('models/Ok.response.yaml')).toBe('status: "200"\n');
        await expect(readModelTree(root, 'w1')).resolves.toEqual([
            expect.objectContaining({ kind: 'response', name: 'NotFound', status: '404' }),
            expect.objectContaining({ kind: 'response', name: 'Ok', status: '200' }),
        ]);
    });

    it('may be called as a model is, and not as another response', async () => {
        const { root } = workspace;

        await createModel(root, 'w1', { name: 'Problem' });
        await createResponses(root, 'w1', [{ name: 'Problem' }]);

        await expect(createResponses(root, 'w1', [{ name: 'problem' }])).rejects.toThrow('problem');
        await expect(addResponseFile(root, 'w1', { name: 'Not found' })).rejects.toThrow(
            'Not found',
        );
        await expect(readModelTree(root, 'w1')).resolves.toEqual([
            expect.objectContaining({ kind: 'model', name: 'Problem' }),
            expect.objectContaining({ kind: 'response', name: 'Problem' }),
        ]);
    });

    it('is one file the tree of models files by its kind', async () => {
        const made = { kind: 'response' as const, name: 'Made', text: "status: '201'\n" };

        await createComponent(workspace.root, 'w1', made);

        expect(componentFileName(made)).toBe('Made.response.yaml');
        expect(await workspace.read('models/models.yaml')).toContain('Made.response.yaml');
    });
});
