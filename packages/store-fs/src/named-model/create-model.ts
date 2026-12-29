import { mkdir, open } from 'node:fs/promises';

import { assertModelName, childPath, type ItemOrigin, modelFileName } from '@mandor/schema';

import { NameTakenError } from '../collection/name-taken-error.js';
import { atomicWrite } from '../disk/atomic-write.js';
import { documentOf } from '../disk/document-of.js';
import { documentTextWith } from '../disk/document-text.js';
import { writeRefusal } from '../disk/write-refusal.js';
import { treeFileNames } from '../tree/tree-entries.js';
import { appendToTreeLevel } from '../tree/tree-order.js';
import { treeDir, treeFileAt } from '../tree/tree-path.js';
import type { TreeSpace } from '../tree/tree-space.js';
import { deleteModel } from './delete-model.js';
import { modelsSpace } from './models-space.js';

type NewModel = {
    name: string;
    folder?: string | undefined;
    description?: string | undefined;
    schema?: string | undefined;
    /** Only an import says it. */
    origin?: ItemOrigin | undefined;
};

/** The text of a brand new model file: no key for what was not said. */
function newModelText({ description = '', schema = '', origin }: NewModel): string {
    const content = {
        ...(description !== '' && { description }),
        schema,
        ...(origin !== undefined && { origin }),
    };

    return documentTextWith(documentOf(content), {});
}

/** Writes the file of a model that no file holds yet; its folder has to be there. */
async function writeNewModel(space: TreeSpace, model: NewModel): Promise<void> {
    const { name, folder = '' } = model;
    const file = treeFileAt(space, childPath(folder, modelFileName(name)));

    try {
        // The flag claims the name, which another window can take between a look and a write.
        await (await open(file, 'wx')).close();
    } catch (error) {
        throw writeRefusal(error, name);
    }

    await atomicWrite(file, newModelText(model));
}

/** Refuses a name no model can take, or one a model or an earlier one of the batch has. */
async function assertNamesFree(space: TreeSpace, models: readonly NewModel[]): Promise<void> {
    const files = await treeFileNames(treeDir(space), space.kind.isFile);
    const taken = new Set(files.map((file) => file.toLowerCase()));

    for (const { name } of models) {
        assertModelName(name);

        const file = modelFileName(name).toLowerCase();

        if (taken.has(file)) {
            throw new NameTakenError(name);
        }

        taken.add(file);
    }
}

/** Each folder takes what arrived in it at the end of its order, in one go. */
async function placeInLevels(space: TreeSpace, models: readonly NewModel[]): Promise<void> {
    for (const [folder, held] of Map.groupBy(models, ({ folder = '' }) => folder)) {
        const keys = held.map(({ name }) => modelFileName(name));

        await appendToTreeLevel(space, folder, keys);
    }
}

/**
 * Writes one model under a name nobody has and leaves the order of its folder as it is: an import
 * orders each level once, when all it brings is there.
 */
export async function addModelFile(
    root: string,
    workspaceId: string,
    model: NewModel,
): Promise<void> {
    const space = modelsSpace(root, workspaceId);

    await assertNamesFree(space, [model]);
    await mkdir(treeDir(space), { recursive: true });
    await writeNewModel(space, model);
}

/** Makes one model under a name nobody has, last in its folder. */
export async function createModel(
    root: string,
    workspaceId: string,
    model: NewModel,
): Promise<void> {
    const { name, folder = '' } = model;

    await addModelFile(root, workspaceId, model);
    await appendToTreeLevel(modelsSpace(root, workspaceId), folder, [modelFileName(name)]);
}

/** Makes many models, all or none. The names there are read once for the whole batch. */
export async function createModels(
    root: string,
    workspaceId: string,
    models: readonly NewModel[],
): Promise<void> {
    const space = modelsSpace(root, workspaceId);
    const made: NewModel[] = [];

    await assertNamesFree(space, models);
    await mkdir(treeDir(space), { recursive: true });

    try {
        for (const model of models) {
            await writeNewModel(space, model);
            made.push(model);
        }

        await placeInLevels(space, models);
    } catch (error) {
        for (const { name, folder } of made) {
            await deleteModel(root, workspaceId, name, folder);
        }

        throw error;
    }
}
