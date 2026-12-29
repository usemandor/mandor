import { isCopy } from '@mandor/shell';
import { createI18n } from '@mandor/i18n';
import type { ModelNode } from '@mandor/schema';
import { translatorIn } from '@mandor/shell/testing/tab-kind';
import { beforeEach, describe, expect, it } from 'vitest';

import { deleteModelQuestion } from '../../src/lib/delete-model-question.js';
import { drawnModels } from '../../src/lib/drawn-models.js';
import { freeModelName } from '../../src/lib/free-model-name.js';
import { applyModelChange, renamedPath } from '../../src/lib/model-changes.js';
import { modelEntity } from '../../src/lib/model-entity.js';
import { modelEntries } from '../../src/lib/model-entries.js';
import { modelLineOf } from '../../src/lib/model-line-of.js';
import { modelNamed, modelNames, modelsWithin } from '../../src/lib/model-nodes.js';
import { modelNameOf, modelResource, modelWorkspaceOf } from '../../src/lib/model-resource.js';
import { nameRefusal } from '../../src/lib/name-refusal.js';
import { usesOutside } from '../../src/lib/uses-outside.js';
import { workspaceModelEntries } from '../../src/lib/workspace-model-entries.js';
import {
    folderNode,
    modelNode,
    openWorkspace,
    resourceOf,
    responseNode,
} from '../support/model-tree.js';

const COPY: ModelNode = { ...modelNode('Order', 'b'), duplicate: true } as ModelNode;
const TREE = [modelNode('Order'), folderNode('b', 'Billing', [COPY, modelNode('Money', 'b')])];
const messages = createI18n('en').getFixedT('en', 'models') as never;

beforeEach(() => {
    openWorkspace(TREE);
});

describe('the names of the models', () => {
    it('numbers a taken name with a dash, whatever its case', () => {
        expect(freeModelName('Model', [])).toBe('Model');
        expect(freeModelName('Model', ['model', 'Model-2'])).toBe('Model-3');
    });

    it('refuses a name that cannot name a file or that another model wears', () => {
        expect(nameRefusal(TREE, 'Order', 'Order')).toBeUndefined();
        expect(nameRefusal(TREE, 'Order', 'order')).toBeUndefined();
        expect(nameRefusal(TREE, 'Order', 'two words')).toBe('invalidName');
        expect(nameRefusal(TREE, 'Order', 'money')).toBe('takenName');
        expect(nameRefusal(TREE, 'Order', 'Invoice')).toBeUndefined();
    });

    it('reads the models of a line and leaves copies out of the names', () => {
        expect(
            modelsWithin(folderNode('b', 'Billing', [COPY, modelNode('Money', 'b')])).map(
                (model) => model.name,
            ),
        ).toEqual(['Order', 'Money']);
        expect(isCopy(COPY)).toBe(true);
        expect(modelNamed(TREE, 'Order')?.path).toBe('Order.model.yaml');
        expect(modelNames(TREE)).toEqual(['Order', 'Order', 'Money']);
    });

    it('names a model by one resource, wherever it sits', () => {
        const resource = modelResource('Local APIs', 'events', 'Money');

        expect(modelNameOf(resource)).toBe('Money');
        expect(modelWorkspaceOf(resource)).toBe('events');
        expect(modelEntity('events', 'Money')).toEqual({
            area: 'model',
            workspaceId: 'events',
            name: 'Money',
        });
    });

    it('finds the line of the tab in front only in its own workspace', () => {
        expect(modelLineOf(TREE, resourceOf('Money'), 'events')).toBe('b/Money.model.yaml');
        expect(modelLineOf(TREE, resourceOf('Money'), 'other')).toBeNull();
        expect(modelLineOf(TREE, resourceOf('Nothing'), 'events')).toBeNull();
        expect(modelLineOf(TREE, null, 'events')).toBeNull();
    });
});

describe('a rename drawn before disk answers', () => {
    it('moves the file of a model with its name and keeps its folder', () => {
        expect(renamedPath('b/Money.model.yaml', 'Cash')).toBe('b/Cash.model.yaml');

        const renamed = applyModelChange(TREE, {
            kind: 'rename',
            path: 'b/Money.model.yaml',
            name: 'Cash',
        });
        const folder = renamed.find((node) => node.kind === 'folder');

        expect(folder && modelNames([folder])).toContain('Cash');
        expect(
            applyModelChange(TREE, { kind: 'rename', path: 'b', name: 'Pay' }).map(
                (node) => node.title,
            ),
        ).toContain('Pay');
    });

    it('draws only what waits for the open workspace', () => {
        const change = { kind: 'remove' as const, path: 'Order.model.yaml' };

        expect(drawnModels(TREE, [{ workspaceId: 'events', change }]).nodes).toHaveLength(1);
        expect(drawnModels(TREE, [{ workspaceId: 'other', change }]).nodes).toHaveLength(2);
    });
});

describe('what the search of the lateral finds', () => {
    it('lists every model once, under its folders', () => {
        const entries = modelEntries(TREE, 'Local APIs', 'events');

        expect(entries.map((entry) => entry.name)).toEqual(['Order', 'Money']);
        expect(entries[1]?.resource).toBe(resourceOf('Money'));
        expect(workspaceModelEntries('Local APIs', 'events', translatorIn())).toEqual(entries);
    });
});

describe('what is asked before deleting', () => {
    it('says what leaves, and in how many places it is used', () => {
        const [order, billing] = TREE as [ModelNode, ModelNode];

        expect(deleteModelQuestion([order], 0, messages).body).toContain('Order');
        expect(deleteModelQuestion([order], 2, messages).body).toContain('2 places');
        expect(deleteModelQuestion([billing], 0, messages).body).toContain('2 models');
        expect(deleteModelQuestion([folderNode('e', 'Empty')], 0, messages).body).toContain(
            'no model',
        );
        expect(deleteModelQuestion(TREE, 0, messages).body).toContain('2 entries');
    });

    it('counts in requests what only shared responses are used by', () => {
        const errors = folderNode('f', 'Errors', [responseNode('Denied', '401', 'f')]);
        const mixed = folderNode('g', 'Both', [responseNode('Gone'), modelNode('Line', 'g')]);

        expect(deleteModelQuestion([errors], 2, messages).body).toContain('2 requests');
        expect(deleteModelQuestion([responseNode('Denied')], 1, messages).body).toContain(
            '1 request,',
        );
        expect(deleteModelQuestion([mixed], 2, messages).body).toContain('2 places');
    });

    it('counts the things outside what is deleted, each once', () => {
        const use = (name: string, at: string[]) => ({
            entity: { area: 'model' as const, workspaceId: 'events', name },
            name,
            at,
            rewritten: false,
        });

        expect(
            usesOutside(
                [use('Line', ['/a', '/b']), use('Line', ['/a']), use('Cash', ['/c'])],
                ['Order'],
            ),
        ).toBe(2);
    });
});
