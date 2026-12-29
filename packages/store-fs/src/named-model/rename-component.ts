import { assertModelName, assertResponseName, childPath } from '@mandor/schema';

import { NameTakenError } from '../collection/name-taken-error.js';
import { applyAllOrNone, type DiskStep } from '../disk/all-or-none.js';
import { atomicWrite } from '../disk/atomic-write.js';
import { renameWithRetry } from '../disk/rename-with-retry.js';
import { renamePin } from '../pins/rename-pin.js';
import { renameInTreeLevel } from '../tree/tree-order.js';
import { posixRelative, treeFileAt, treeLevelFile } from '../tree/tree-path.js';
import { type Component, type ComponentKind, componentFileName } from './component.js';
import { componentCalls, type ModelRenamed, type Rewrite } from './component-calls.js';
import { isFileTaken } from './model-names.js';
import { ModelRenameError } from './model-rename-error.js';
import { standingComponent } from './standing-component.js';

const ASSERT_NAME: Record<ComponentKind, (name: string) => void> = {
    model: assertModelName,
    response: assertResponseName,
};

/** Writing a new text over a file that called it, or its old one back. */
function rewriteOf(calling: Rewrite, to: string): DiskStep {
    const text = calling.renamed(to);

    return {
        file: calling.path,
        apply: () => atomicWrite(calling.file, text),
        revert: () => atomicWrite(calling.file, calling.text),
    };
}

/**
 * Gives a model or a shared response another name and makes everything of the workspace call it
 * by it. The new name is refused before anything is written, and every new text is made before
 * the first one lands. A file that does not let itself be written undoes the whole rename:
 * `ModelRenameError`.
 */
export async function renameComponent(
    root: string,
    workspaceId: string,
    component: Component,
    to: string,
): Promise<ModelRenamed> {
    const { kind, name } = component;

    ASSERT_NAME[kind](to);

    if (name === to) {
        return { renamed: 0, review: [] };
    }

    const { space, folder, file, fileName } = await standingComponent(root, workspaceId, component);
    const toName = componentFileName({ kind, name: to });

    if (name.toLowerCase() !== to.toLowerCase() && (await isFileTaken(space, toName))) {
        throw new NameTakenError(to);
    }

    const calls = await componentCalls(root, workspaceId, component);
    const rewrites = calls.rewrites.map((calling) => rewriteOf(calling, to));
    const toFile = treeFileAt(space, childPath(folder, toName));
    const named: DiskStep = {
        file: posixRelative(root, file),
        apply: () => renameWithRetry(file, toFile),
        revert: () => renameWithRetry(toFile, file),
    };
    const placed: DiskStep = {
        file: posixRelative(root, treeLevelFile(space, folder)),
        apply: () => renameInTreeLevel(space, folder, fileName, toName),
    };
    const stopped = await applyAllOrNone([rewrites, [named], [placed]]);

    if (stopped !== undefined) {
        throw new ModelRenameError(stopped, kind);
    }

    // A pin names a model by its file, as it names a doc.
    await renamePin(root, workspaceId, { area: 'models', from: fileName, to: toName });

    return calls.outcome;
}
