import type { SchemaWarnings } from '@mandor/runner';
import { readModelSchemas } from '@mandor/store-fs';
import { closestMatch } from 'leven';

/** How many letters of a name may be off and still be taken for a slip of another. */
const NEAR = 3;

type Place = { root: string; workspaceId: string };

/** The model a name that calls none was most likely written for. */
function similarTo(name: string, names: readonly string[]): { similar?: string } {
    const maxDistance = Math.min(NEAR, Math.ceil(name.length / NEAR));
    const near =
        names.find((each) => each.toLowerCase() === name.toLowerCase()) ??
        closestMatch(name, names, { maxDistance });

    return near === undefined ? {} : { similar: near };
}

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
        missingModels: missingModels.map((each) => ({ ...each, ...similarTo(each.name, names) })),
    };
}
