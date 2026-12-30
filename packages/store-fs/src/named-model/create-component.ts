import { mkdir } from 'node:fs/promises';

import { childPath } from '@mandor/schema';

import { NameTakenError } from '../collection/name-taken-error.js';
import { writeNewFile } from '../disk/atomic-write.js';
import { writeRefusal } from '../disk/write-refusal.js';
import { treeFileNames } from '../tree/tree-entries.js';
import { appendToTreeLevel } from '../tree/tree-order.js';
import { treeDir, treeFileAt } from '../tree/tree-path.js';
import type { TreeSpace } from '../tree/tree-space.js';
import { type Component, componentFileName } from './component.js';
import { deleteComponent } from './delete-component.js';
import { modelsSpace } from './models-space.js';

/** A model or a shared response to write under a name nobody of its kind has. */
export type NewComponent = Component & { folder?: string | undefined; text: string };

/** Writes a file that nothing holds yet; its folder has to be there. */
async function writeNew(space: TreeSpace, made: NewComponent): Promise<void> {
    const { name, folder = '' } = made;
    const file = treeFileAt(space, childPath(folder, componentFileName(made)));

    try {
        // One write claims the name, which another window can take between a look and a write,
        // and lands the text with it: a cut never leaves an empty file under the name.
        await writeNewFile(file, made.text, true);
    } catch (error) {
        throw writeRefusal(error, name);
    }
}

/** Refuses a name one of its kind, or an earlier one of the batch, has. */
async function assertNamesFree(space: TreeSpace, batch: readonly NewComponent[]): Promise<void> {
    const files = await treeFileNames(treeDir(space), space.kind.isFile);
    const taken = new Set(files.map((file) => file.toLowerCase()));

    for (const made of batch) {
        const file = componentFileName(made).toLowerCase();

        if (taken.has(file)) {
            throw new NameTakenError(made.name);
        }

        taken.add(file);
    }
}

/** Each folder takes what arrived in it at the end of its order, in one go. */
async function placeInLevels(space: TreeSpace, batch: readonly NewComponent[]): Promise<void> {
    for (const [folder, held] of Map.groupBy(batch, ({ folder = '' }) => folder)) {
        await appendToTreeLevel(space, folder, held.map(componentFileName));
    }
}

/**
 * Writes one under a name nobody has and leaves the order of its folder as it is: an import
 * orders each level once, when all it brings is there.
 */
export async function addComponentFile(
    root: string,
    workspaceId: string,
    made: NewComponent,
): Promise<void> {
    const space = modelsSpace(root, workspaceId);

    await assertNamesFree(space, [made]);
    await mkdir(treeDir(space), { recursive: true });
    await writeNew(space, made);
}

/** Makes one under a name nobody has, last in its folder. */
export async function createComponent(
    root: string,
    workspaceId: string,
    made: NewComponent,
): Promise<void> {
    await addComponentFile(root, workspaceId, made);
    await placeInLevels(modelsSpace(root, workspaceId), [made]);
}

/** Makes many, all or none. The names there are read once for the whole batch. */
export async function createComponents(
    root: string,
    workspaceId: string,
    batch: readonly NewComponent[],
): Promise<void> {
    const space = modelsSpace(root, workspaceId);
    const written: NewComponent[] = [];

    await assertNamesFree(space, batch);
    await mkdir(treeDir(space), { recursive: true });

    try {
        for (const made of batch) {
            await writeNew(space, made);
            written.push(made);
        }

        await placeInLevels(space, batch);
    } catch (error) {
        for (const made of written) {
            await deleteComponent(root, workspaceId, made, made.folder ?? '');
        }

        throw error;
    }
}
