import { createModel } from '../named-model/create-model.js';
import { writeModel } from '../named-model/write-model.js';
import { folderTitles } from './folder-titles.js';
import { importedTrees } from './imported-trees.js';
import type { WritableEntry } from './writable-entry.js';

/**
 * Writes one model under its name, its schema as it arrived. A new one is born in the folders the
 * document names; one already there stays where the person has it. The plan brings no model that
 * says what one there already says, and none under the name of one that says something else.
 */
export async function writeModelEntry(
    root: string,
    workspaceId: string,
    entry: WritableEntry,
    { models } = importedTrees(root, workspaceId),
): Promise<void> {
    const { schema, description, folder: titles } = entry.resource.fields;
    const name = entry.route;

    if (typeof schema !== 'string') {
        throw new Error(`the model ${name} carries no schema`);
    }

    const said = typeof description === 'string' ? { description, schema } : { schema };

    await models.write(name, folderTitles(titles), ({ folder, standing }) =>
        standing
            ? writeModel(root, workspaceId, name, said)
            : createModel(root, workspaceId, { name, folder, ...said }),
    );
}
