import type { Workspace } from '@mandor/schema';
import { loadRepo, readModelSchemas, writtenRefs } from '@mandor/store-fs';
import { namedRefsIn } from '@mandor/validate';

import { similarName } from '../named-model/similar-name.js';
import { callerNames } from './caller-names.js';

/**
 * A `$ref` that calls no model of its workspace: the file, what writes it, where in it and the
 * name written.
 */
export type MissingModel = {
    file: string;
    item: string;
    at: string;
    name: string;
    similar?: string;
};

async function ofWorkspace(root: string, workspace: Workspace): Promise<MissingModel[]> {
    const written = await writtenRefs(root, workspace.id);
    const models = await readModelSchemas(root, workspace.id);
    const itemOf = await callerNames(root, workspace);
    const names = [...models.keys()];

    return written.flatMap(({ path, at, text }) =>
        namedRefsIn(text)
            .filter((name) => !models.has(name))
            .map((name) => ({
                file: path,
                item: itemOf(path),
                at,
                name,
                ...similarName(name, names),
            })),
    );
}

/** Every call of a repo to a model that is not there, a workspace at a time. */
export async function missingModels(root: string): Promise<MissingModel[]> {
    const { workspaces } = await loadRepo(root);
    const found: MissingModel[] = [];

    for (const workspace of workspaces) {
        found.push(...(await ofWorkspace(root, workspace)));
    }

    return found;
}
