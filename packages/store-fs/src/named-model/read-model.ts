import { basename, join } from 'node:path';

import { type ModelContent, MODEL_SUFFIX, modelFileName, parseModelFile } from '@mandor/schema';
import { modelSaidOf } from '@mandor/interop-core';
import type { NamedSchemas } from '@mandor/validate';

import { inGroups } from '../disk/in-groups.js';
import { readDocument } from '../disk/read-document.js';
import { treeFilePaths } from '../tree/tree-entries.js';
import { folderOfTreeFile, treeDir } from '../tree/tree-path.js';
import { readModelDocument } from './model-document.js';
import { modelsSpace } from './models-space.js';

/** A model as a person reads it: what it says, not the import that wrote it. */
export type Model = Omit<ModelContent, 'origin'> & { name: string; folder: string };

/** One model, found by its name in whichever folder holds it. */
export async function readModel(root: string, workspaceId: string, name: string): Promise<Model> {
    const { value } = await readModelDocument(root, workspaceId, name);
    const space = modelsSpace(root, workspaceId);
    const folder = folderOfTreeFile(space, modelFileName(name));

    return { name, folder, ...modelSaidOf(value) };
}

/** The file that claims each name: the first one in claim order. */
function claimingFiles(paths: readonly string[]): [string, string][] {
    const claims = new Map<string, string>();

    for (const path of paths) {
        const name = basename(path).slice(0, -MODEL_SUFFIX.length);

        if (!claims.has(name)) {
            claims.set(name, path);
        }
    }

    return [...claims];
}

/**
 * What the file of every model of a workspace holds, by its name. A file nobody can read holds an
 * empty schema: the model is there, and whoever calls it is told it cannot be read.
 */
export async function readModelContents(
    root: string,
    workspaceId: string,
): Promise<ReadonlyMap<string, ModelContent>> {
    const space = modelsSpace(root, workspaceId);
    const top = treeDir(space);
    const claims = claimingFiles(await treeFilePaths(top, space.kind.isFile));
    const read = await inGroups(claims, async ([name, path]) => {
        const document = await readDocument(join(top, path), parseModelFile);

        return [name, document.ok ? document.value : { schema: '' }] as const;
    });

    return new Map(read);
}

/** The schema of every model of a workspace, by the name a `$ref` calls it. */
export async function readModelSchemas(root: string, workspaceId: string): Promise<NamedSchemas> {
    const contents = await readModelContents(root, workspaceId);

    return new Map([...contents].map(([name, { schema }]) => [name, schema]));
}
