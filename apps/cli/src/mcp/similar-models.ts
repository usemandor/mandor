import type { SchemaWarnings } from '@mandor/runner';
import { readModelSchemas } from '@mandor/store-fs';

import { similarName } from '../named-model/similar-name.js';

type Place = { root: string; workspaceId: string };

/** The warnings of a write, each model that is not there with the one its name resembles. */
export async function withSimilarModels<T extends SchemaWarnings>(
    warnings: T,
    { root, workspaceId }: Place,
): Promise<T> {
    const { missingModels } = warnings;

    if (missingModels === undefined) {
        return warnings;
    }

    const names = [...(await readModelSchemas(root, workspaceId)).keys()];

    return {
        ...warnings,
        missingModels: missingModels.map((each) => ({
            ...each,
            ...similarName(each.name, names),
        })),
    };
}
