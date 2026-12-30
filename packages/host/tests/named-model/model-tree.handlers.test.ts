import { turnOver } from '@mandor/store-fs';
import type { ModelNode } from '@mandor/schema';
import { beforeEach, describe, expect, it } from 'vitest';

import { lastSubject } from '../support/repo-history.js';
import { CHANNELS, modelsOnScreen } from './model-workspace.js';

const screen = modelsOnScreen();

async function tree(): Promise<ModelNode[]> {
    const listed = await screen.call(CHANNELS.modelList);

    return listed.ok ? (listed.value as ModelNode[]) : [];
}

/** The tree as the paths in reading order, folders with a slash at the end. */
function pathsOf(nodes: ModelNode[]): string[] {
    return nodes.flatMap((node) =>
        node.kind === 'folder' ? [`${node.path}/`, ...pathsOf(node.children)] : [node.path],
    );
}

async function said(): Promise<string | undefined> {
    await turnOver(screen.root);

    return lastSubject(screen.root);
}

const USER = 'User.model.yaml';
const ALTA = 'Alta.model.yaml';

beforeEach(async () => {
    await screen.call(CHANNELS.modelCreateFolder, { parent: '', id: 'sales', name: 'Ventas' });
    await screen.call(CHANNELS.modelCreate, { name: 'User', folder: 'sales' });
    await screen.call(CHANNELS.modelCreate, { name: 'Alta' });
});

/** The tree-handlers every tree of a workspace shares, as the models set them. */
describe('the folders of the models from the window', () => {
    it('lists them nested', async () => {
        expect(pathsOf(await tree())).toEqual(['sales/', `sales/${USER}`, ALTA]);
    });

    it('renames a folder, which keeps its path', async () => {
        await screen.call(CHANNELS.modelRenameFolder, { folder: 'sales', name: 'Compras' });

        expect(await tree()).toContainEqual(
            expect.objectContaining({ kind: 'folder', path: 'sales', title: 'Compras' }),
        );
        await expect(said()).resolves.toBe('rename folder Compras');
    });

    it('moves a model into a folder, above a sibling', async () => {
        await screen.call(CHANNELS.modelMove, { from: ALTA, parent: 'sales', before: USER });

        expect(pathsOf(await tree())).toEqual(['sales/', `sales/${ALTA}`, `sales/${USER}`]);
        await expect(said()).resolves.toBe('move model Alta to Ventas');
    });

    it('orders a level by hand, and says it of the folder', async () => {
        await screen.call(CHANNELS.modelMove, { from: ALTA, parent: '', before: 'sales' });

        expect(pathsOf(await tree())).toEqual([ALTA, 'sales/', `sales/${USER}`]);
        await expect(said()).resolves.toBe('reorder folder API de pagos');
    });

    it('moves a folder inside another, never into itself', async () => {
        await screen.call(CHANNELS.modelCreateFolder, { parent: '', id: 'all', name: 'Todo' });

        await expect(
            screen.call(CHANNELS.modelMove, { from: 'sales', parent: 'sales', before: null }),
        ).resolves.toMatchObject({ ok: false, error: { code: 'bad-request' } });

        await screen.call(CHANNELS.modelMove, { from: 'sales', parent: 'all', before: null });

        await expect(said()).resolves.toBe('move folder Ventas to Todo');
    });

    it('deletes a folder with what it holds', async () => {
        await screen.call(CHANNELS.modelDeleteFolder, { folder: 'sales' });

        expect(pathsOf(await tree())).toEqual([ALTA]);
        await expect(said()).resolves.toBe('delete folder Ventas');
    });
});
