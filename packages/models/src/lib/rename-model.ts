import { componentName, type ModelNode } from '@mandor/schema';
import { bridge, fireAndForget, originName, reloadPins, shellStore } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import { freeModelName } from './free-model-name.js';
import { loadModelSchemas } from './load-model-schemas.js';
import { renamedPath } from './model-changes.js';
import { LEAF_KINDS } from './leaf-kinds.js';
import { landingModel } from './model-landing.js';
import { responseNamed, responseNames, type ComponentLeaf } from './model-nodes.js';
import { modelTree } from './model-tree.js';

/** Moves what the window shows under one name of a component to another. */
function moveShown(workspaceId: string, from: ComponentLeaf, name: string): void {
    const { resourceOf } = LEAF_KINDS[from.kind];
    const before = resourceOf(originName(), workspaceId, from.name);
    const after = resourceOf(originName(), workspaceId, name);
    const path = renamedPath(from.path, name, from.kind);
    const store = modelsStore.getState();

    store.moveText(before, after);
    shellStore.getState().moveResource(before, after);
    store.setSelected(store.selected.map((each) => (each === from.path ? path : each)));
}

/** A rename disk refused: what was typed meanwhile goes to the file that is still there. */
function takeBackRename(workspaceId: string, node: ComponentLeaf, to: string): void {
    const { cancel, resend, resourceOf } = LEAF_KINDS[node.kind];

    cancel(resourceOf(originName(), workspaceId, to));
    moveShown(
        workspaceId,
        { ...node, name: to, path: renamedPath(node.path, to, node.kind) },
        node.name,
    );
    resend(resourceOf(originName(), workspaceId, node.name));
}

async function renameFolder(workspaceId: string, path: string, title: string): Promise<void> {
    await modelTree.write(workspaceId, [
        {
            change: { kind: 'rename', path, name: title },
            write: () => bridge.model.renameFolder({ workspaceId, folder: path, name: title }),
        },
    ]);
}

/**
 * Gives a component another name, on screen at once, its tabs with it. Disk makes everything
 * that calls it call it by the new one; a name it refuses goes back and the notice keeps what was
 * typed. Scripts are not rewritten: how many still say the old name of a model is told.
 */
async function renameLeaf(workspaceId: string, node: ComponentLeaf, to: string): Promise<boolean> {
    const { flush, rename, resourceOf } = LEAF_KINDS[node.kind];
    const before = resourceOf(originName(), workspaceId, node.name);
    const after = resourceOf(originName(), workspaceId, to);
    let stale = 0;

    const written = modelTree.write(workspaceId, [
        {
            change: { kind: 'rename', path: node.path, name: to },
            write: async () => {
                await flush(before);

                const result = await rename({ workspaceId, name: node.name, to });

                stale = result.ok ? (result.value.review?.length ?? 0) : 0;

                return result;
            },
        },
    ]);

    landingModel(after, written);
    moveShown(workspaceId, node, to);

    if (!(await written)) {
        takeBackRename(workspaceId, node, to);

        return false;
    }

    fireAndForget(reloadPins(workspaceId));

    if (modelsStore.getState().schemasOf === workspaceId) {
        fireAndForget(loadModelSchemas(workspaceId));
    }

    if (stale > 0) {
        modelsStore.getState().setStale({ workspaceId, name: to, count: stale });
    }

    return true;
}

/**
 * Renames a shared response from one of the requests that call it. A name disk would not take is
 * made one it takes: nothing is refused to whoever types on the row of an example.
 */
export async function renameResponse(
    workspaceId: string,
    name: string,
    wanted: string,
): Promise<void> {
    const { nodes } = modelsStore.getState();
    const node = responseNamed(nodes, name);
    const others = responseNames(nodes).filter((each) => each !== name);
    const to = freeModelName(componentName(wanted, 'Response'), others);

    if (node === undefined || wanted === name || to === name) {
        return;
    }

    if (await renameLeaf(workspaceId, node, to)) {
        modelsStore.getState().setNotice({ kind: 'renamed', name: to });
    }
}

/** Renames a line of the tree: a folder by its title, a component by its name. */
export async function renameModelLine(
    workspaceId: string,
    node: ModelNode,
    name: string,
): Promise<void> {
    if (node.title === name) {
        return;
    }

    if (node.kind === 'folder') {
        await renameFolder(workspaceId, node.path, name);

        return;
    }

    await renameLeaf(workspaceId, node, name);
}
