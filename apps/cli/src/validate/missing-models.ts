import { loadRepo, readModelSchemas, writtenRefs } from '@mandor/store-fs';
import { namedRefsIn } from '@mandor/validate';

import { similarName } from '../named-model/similar-name.js';

/** A `$ref` that calls no model of its workspace: the file, where in it and the name written. */
export type MissingModel = { file: string; at: string; name: string; similar?: string };

async function ofWorkspace(root: string, workspaceId: string): Promise<MissingModel[]> {
    const written = await writtenRefs(root, workspaceId);
    const models = await readModelSchemas(root, workspaceId);
    const names = [...models.keys()];

    return written.flatMap(({ path, at, text }) =>
        namedRefsIn(text)
            .filter((name) => !models.has(name))
            .map((name) => ({ file: path, at, name, ...similarName(name, names) })),
    );
}

/** Every call of a repo to a model that is not there, a workspace at a time. */
export async function missingModels(root: string): Promise<MissingModel[]> {
    const { workspaces } = await loadRepo(root);
    const found: MissingModel[] = [];

    for (const { id } of workspaces) {
        found.push(...(await ofWorkspace(root, id)));
    }

    return found;
}
