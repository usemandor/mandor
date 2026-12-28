import { entityOfPath, type FileEntity } from '../repo/entity-of-path.js';
import { nameInText } from '../repo/name-in-text.js';
import { callingFiles } from './calling-files.js';

/** A place a model is used: the thing of the workspace, by its name, and where inside it. */
export type ModelUse = { entity: FileEntity; name: string; at: string[] };

/** Where a model is used: every item, connection and model that calls it. */
export async function modelUses(
    root: string,
    workspaceId: string,
    name: string,
): Promise<ModelUse[]> {
    const files = await callingFiles(root, workspaceId, name);

    return files.flatMap(({ path, text, calls }) => {
        const entity = entityOfPath(path);

        return entity === null
            ? []
            : [{ entity, name: nameInText(path, text), at: calls.map(({ at }) => at) }];
    });
}
