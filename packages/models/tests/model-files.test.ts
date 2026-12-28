import { failure, success } from '@mandor/ipc';
import { bridge, selectOpenResources, shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createModel } from '../src/lib/create-model.js';
import { deleteModelLines, modelThing } from '../src/lib/delete-model.js';
import { duplicateModel } from '../src/lib/duplicate-model.js';
import { foldWorkspaceModels } from '../src/lib/fold-workspace-models.js';
import { loadModelSchemas } from '../src/lib/load-model-schemas.js';
import { loadModelText, reloadModelText } from '../src/lib/load-model-text.js';
import { loadModels } from '../src/lib/load-models.js';
import { landingModel, modelLanded } from '../src/lib/model-landing.js';
import type { ModelLeaf } from '../src/lib/model-nodes.js';
import { modelTreeView } from '../src/lib/model-tree-view.js';
import { modelTree } from '../src/lib/model-tree.js';
import { openModel } from '../src/lib/open-model.js';
import { openUse } from '../src/lib/open-use.js';
import {
    cancelModelWrite,
    flushModelWrite,
    holdModelWrite,
    scheduleModelWrite,
} from '../src/lib/pending-model-write.js';
import { READING_STRIP } from '../src/lib/reading-strip.js';
import { refreshModels } from '../src/lib/refresh-models.js';
import { renameModelLine } from '../src/lib/rename-model.js';
import { takeReadTurn } from '../src/lib/take-read-turn.js';
import { modelsStore } from '../src/models-store.js';
import { folderNode, modelNode, openWorkspace, resourceOf } from './support/model-tree.js';

const ORDER = resourceOf('Order');
const LEAF = modelNode('Order') as ModelLeaf;
const FOLDER = folderNode('b', 'Billing', [modelNode('Money', 'b')]);
const TEXT = { description: 'An order', schema: '{}' };

function open(): readonly string[] {
    return selectOpenResources(shellStore.getState());
}

beforeEach(() => {
    openWorkspace([LEAF, FOLDER]);
});

describe('what the window reads of the models', () => {
    it('lists the tree and keeps every schema by name', async () => {
        vi.spyOn(bridge.model, 'schemas').mockResolvedValue(
            success([{ name: 'Order', schema: '{}' }]),
        );
        await loadModels('events');
        await loadModelSchemas('events');

        expect(modelsStore.getState().nodes).toHaveLength(2);
        expect(modelsStore.getState().schemas).toEqual({ Order: '{}' });
    });

    it('reads the text of a model once, and again when disk changes it', async () => {
        const read = vi
            .spyOn(bridge.model, 'read')
            .mockResolvedValue(success({ name: 'Order', folder: '', schema: '{}' }));

        await loadModelText(ORDER);
        await loadModelText(ORDER);

        expect(read).toHaveBeenCalledTimes(1);
        expect(modelsStore.getState().texts[ORDER]).toEqual({ description: '', schema: '{}' });

        read.mockResolvedValue(success({ name: 'Order', folder: '', schema: '1' }));
        await reloadModelText(ORDER);

        expect(modelsStore.getState().texts[ORDER]?.schema).toBe('1');
        expect(takeReadTurn(ORDER)()).toBe(true);
    });

    it('says what a read was refused with', async () => {
        vi.spyOn(bridge.model, 'read').mockResolvedValue(failure('fs-read', 'no'));
        await loadModelText(ORDER);

        expect(modelsStore.getState().error).toBe('fs-read');
    });

    it('reads again what a change on disk made stale', async () => {
        const schemas = vi.spyOn(bridge.model, 'schemas');
        const read = vi.spyOn(bridge.model, 'read');

        modelsStore.getState().setText(ORDER, TEXT);
        modelsStore.getState().wantSchemas('events');
        refreshModels('events', [{ area: 'model', workspaceId: 'events', name: 'Order' }]);

        await vi.waitFor(() => {
            expect(read).toHaveBeenCalled();
        });
        expect(schemas).toHaveBeenCalled();
        expect(bridge.model.list).toHaveBeenCalled();
    });
});

describe('what is typed in a model', () => {
    it('is on screen at once and written behind, after the file is there', async () => {
        const write = vi.spyOn(bridge.model, 'write').mockResolvedValue(success({}));
        let land: () => void = vi.fn();

        landingModel(
            ORDER,
            new Promise<void>((resolve) => {
                land = resolve;
            }),
        );
        scheduleModelWrite(ORDER, TEXT, vi.fn());

        expect(modelsStore.getState().texts[ORDER]).toEqual(TEXT);

        const flushed = flushModelWrite(ORDER);

        land();
        await flushed;
        await modelLanded(ORDER);

        expect(write).toHaveBeenCalledWith({ workspaceId: 'events', name: 'Order', ...TEXT });
    });

    it('is not written once cancelled or held', async () => {
        const write = vi.spyOn(bridge.model, 'write');
        const release = holdModelWrite(ORDER);

        scheduleModelWrite(ORDER, TEXT, vi.fn());
        cancelModelWrite(ORDER);
        release();
        await flushModelWrite(ORDER);

        expect(write).not.toHaveBeenCalled();
    });
});

describe('making a model', () => {
    it('opens it and names it before disk answers', async () => {
        const create = vi.spyOn(bridge.model, 'create');
        const made = createModel('events', 'Order');

        expect(open()).toContain(resourceOf('Order-2'));
        expect(modelsStore.getState().renaming).toBe('Order-2.model.yaml');

        await made;

        expect(create).toHaveBeenCalledWith(expect.objectContaining({ name: 'Order-2' }));
    });

    it('takes back the tab when disk refuses it', async () => {
        vi.spyOn(bridge.model, 'create').mockResolvedValue(failure('fs-full', 'no'));
        await createModel('events', 'New');

        expect(open()).toEqual([]);
        expect(modelsStore.getState().renaming).toBeNull();
    });

    it('copies what another says, and says why when it cannot be read', async () => {
        const create = vi.spyOn(bridge.model, 'create');

        vi.spyOn(bridge.model, 'read').mockResolvedValueOnce(
            success({ name: 'Order', folder: '', schema: '{}', description: 'An order' }),
        );
        await duplicateModel('events', LEAF);

        expect(create).toHaveBeenCalledWith(expect.objectContaining({ name: 'Order-2', ...TEXT }));

        vi.spyOn(bridge.model, 'read').mockResolvedValueOnce(failure('fs-read', 'no'));
        await duplicateModel('events', LEAF);

        expect(modelsStore.getState().error).toBe('fs-read');
    });
});

describe('renaming a model', () => {
    it('moves its tab and text at once and tells how many scripts kept the old name', async () => {
        const rename = vi
            .spyOn(bridge.model, 'rename')
            .mockResolvedValue(success({ renamed: 1, review: [{}, {}] }) as never);

        openModel('Order');
        modelsStore.getState().setText(ORDER, TEXT);
        modelsStore.getState().wantSchemas('events');

        const renamed = renameModelLine('events', LEAF, 'Cash');

        expect(open()).toEqual([resourceOf('Cash')]);
        expect(modelsStore.getState().texts[resourceOf('Cash')]).toEqual(TEXT);

        await renamed;

        expect(rename).toHaveBeenCalledWith({ workspaceId: 'events', name: 'Order', to: 'Cash' });
        expect(modelsStore.getState().stale).toEqual({
            workspaceId: 'events',
            name: 'Cash',
            count: 2,
        });
    });

    it('goes back to the old name when disk refuses the new one', async () => {
        vi.spyOn(bridge.model, 'rename').mockResolvedValue(failure('bad-request', 'no'));
        openModel('Order');
        modelsStore.getState().setText(ORDER, TEXT);
        await renameModelLine('events', LEAF, 'Cash');

        expect(open()).toEqual([ORDER]);
        expect(modelsStore.getState()).toMatchObject({ error: 'bad-request', errorDetail: 'Cash' });
    });

    it('renames a folder by its title, and nothing when the name is the same', async () => {
        const folder = vi.spyOn(bridge.model, 'renameFolder');

        await renameModelLine('events', FOLDER, 'Billing');
        await renameModelLine('events', FOLDER, 'Payments');

        expect(folder).toHaveBeenCalledTimes(1);
    });
});

describe('deleting models', () => {
    it('removes the file, lets its text go and keeps its tab', async () => {
        const remove = vi.spyOn(bridge.model, 'delete');

        openModel('Order');
        modelsStore.getState().setText(ORDER, TEXT);
        await deleteModelLines('events', [LEAF]);

        expect(remove).toHaveBeenCalledWith({ workspaceId: 'events', name: 'Order' });
        expect(modelsStore.getState().texts[ORDER]).toBeUndefined();
        expect(open()).toEqual([ORDER]);
    });

    it('asks a model back by its name and a folder by its id', () => {
        expect(modelThing('events', LEAF)).toMatchObject({ area: 'model', name: 'Order' });
        expect(modelThing('events', FOLDER)).toMatchObject({ name: 'b' });
    });
});

describe('the tree of models', () => {
    function line(node: typeof FOLDER) {
        return { id: node.path, node, level: 1, expanded: true };
    }

    const press = { altKey: false, keep: false } as never;

    it('opens a model, folds a folder and leaves a copy alone', () => {
        modelTree.fold('events', 'b', false);
        modelTree.fold('events', 'c', false);
        modelTreeView.activate('events', line(LEAF), press);
        modelTreeView.activate('events', line(FOLDER), press);

        expect(open()).toEqual([ORDER]);
        expect(shellStore.getState().openFolders['events']?.['models']).toEqual(['c']);
        expect(modelTreeView.renamable({ ...LEAF, duplicate: true })).toBe(false);
        expect(modelTree.pins).toBeDefined();
    });

    it('closes every folder from the header of the section', () => {
        modelTree.fold('events', 'b', false);

        foldWorkspaceModels();

        expect(shellStore.getState().openFolders['events']?.['models']).toEqual([]);
    });

    it('takes back an untouched model on Escape and keeps a written one', async () => {
        const remove = vi.spyOn(bridge.model, 'delete');

        modelsStore.getState().nameJustMade(LEAF.path);
        modelsStore.getState().setText(ORDER, TEXT);
        await modelTreeView.cancelNaming('events', LEAF);

        expect(remove).not.toHaveBeenCalled();

        modelsStore.getState().forgetText(ORDER);
        modelsStore.getState().nameJustMade(LEAF.path);
        await modelTreeView.cancelNaming('events', LEAF);

        expect(remove).toHaveBeenCalled();
    });
});

describe('opening what uses a model', () => {
    const actions = { onOpenFolder: vi.fn(), onOpenItem: vi.fn(), onOpenConnection: vi.fn() };
    const opening = { actions, aside: false, workspaceId: 'events' };

    it('asks the app for what is not a model, and opens a model itself', () => {
        openUse({ kind: 'folder', path: 'b', section: 'scripts' }, opening);
        openUse({ kind: 'item', path: 'a', itemKind: 'http', section: 'body' }, opening);
        openUse({ kind: 'connection', id: 'c1' }, opening);
        openUse({ kind: 'model', name: 'Order' }, opening);

        expect(actions.onOpenItem).toHaveBeenCalledWith({
            workspaceId: 'events',
            path: 'a',
            itemKind: 'http',
            section: 'body',
            aside: false,
        });
        expect(actions.onOpenFolder).toHaveBeenCalledWith({
            workspaceId: 'events',
            path: 'b',
            section: 'scripts',
            aside: false,
        });
        expect(actions.onOpenConnection).toHaveBeenCalledWith('events', 'c1', false);
        expect(open()).toEqual([ORDER]);
        expect(READING_STRIP).toBe('read');
    });
});
