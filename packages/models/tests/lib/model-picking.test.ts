import { bridge } from '@mandor/shell';
import { failure } from '@mandor/ipc';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { matchingModels } from '../../src/lib/matching-models.js';
import { modelIndex } from '../../src/lib/model-index.js';
import { modelSummary } from '../../src/lib/model-summary.js';
import { moveSchemaToModel } from '../../src/lib/move-schema-to-model.js';
import { modelNode, openWorkspace } from '../support/model-tree.js';

beforeEach(() => {
    openWorkspace();
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('what a list of models says and keeps', () => {
    it('says the first line of a description, without the marks of a heading', () => {
        expect(modelSummary('\n## An amount\nWith currency.')).toBe('An amount');
        expect(modelSummary('  ')).toBeUndefined();
        expect(modelSummary(undefined)).toBeUndefined();
    });

    it('keeps the models whose name or folder has what is written', () => {
        const models = modelIndex([modelNode('Money'), modelNode('Card')]);

        expect(matchingModels(models, ' MON ').map(({ name }) => name)).toEqual(['Money']);
        expect(matchingModels(models, '')).toHaveLength(2);
    });
});

/** `useListWalk`, which walks the list, is tried through the button that opens it. */
describe('moving a schema into a model', () => {
    it('gives the schema back when the disk refuses the model', async () => {
        const onChange = vi.fn();

        vi.spyOn(bridge.model, 'create').mockResolvedValue(failure('fs-write', 'no'));
        await moveSchemaToModel('events', 'Order', '{"type": "object"}', onChange);

        expect(onChange.mock.calls).toEqual([['{\n  "$ref": "Order"\n}'], ['{"type": "object"}']]);
    });
});
