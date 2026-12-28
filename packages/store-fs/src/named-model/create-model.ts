import { mkdir, open } from 'node:fs/promises';

import { assertModelName, childPath, type ItemOrigin, modelFileName } from '@mandor/schema';

import { NameTakenError } from '../collection/name-taken-error.js';
import { atomicWrite } from '../disk/atomic-write.js';
import { documentOf } from '../disk/document-of.js';
import { documentTextWith } from '../disk/document-text.js';
import { writeRefusal } from '../disk/write-refusal.js';
import { placeInTreeLevel } from '../tree/tree-order.js';
import { treeDir, treeFileAt } from '../tree/tree-path.js';
import { isModelNameTaken } from './model-names.js';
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

/** Makes one model under a name nobody has. The exclusive flag refuses another window's. */
export async function createModel(
    root: string,
    workspaceId: string,
    model: NewModel,
): Promise<void> {
    const { name, folder = '' } = model;

    assertModelName(name);

    const space = modelsSpace(root, workspaceId);
    const fileName = modelFileName(name);

    if (await isModelNameTaken(space, name)) {
        throw new NameTakenError(name);
    }

    await mkdir(treeDir(space), { recursive: true });

    const file = treeFileAt(space, childPath(folder, fileName));

    try {
        // The flag claims the name, which another window can take between a look and a write.
        await (await open(file, 'wx')).close();
    } catch (error) {
        throw writeRefusal(error, name);
    }

    await atomicWrite(file, newModelText(model));
    await placeInTreeLevel(space, folder, fileName);
}
