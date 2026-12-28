import { withReferenceAt } from '@mandor/validate';

import { saveAsModel } from './create-model.js';

/**
 * Moves the schema of an editor into a new model and leaves a `$ref` to it in its place, at
 * once. A model the disk refuses gives the schema back.
 */
export async function moveSchemaToModel(
    workspaceId: string,
    name: string,
    schema: string,
    onChange: (schema: string) => void,
): Promise<void> {
    const made = saveAsModel(workspaceId, name, schema);

    onChange(withReferenceAt('', 0, name).text);

    if (!(await made)) {
        onChange(schema);
    }
}
