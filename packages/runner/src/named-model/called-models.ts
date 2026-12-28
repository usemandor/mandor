import { readModelSchemas } from '@mandor/store-fs';
import { namedRefsIn, type NamedSchemas } from '@mandor/validate';

/** Whether any of these texts calls a schema by its name, and so needs the models to be read. */
export function callsAModel(texts: readonly (string | undefined)[]): boolean {
    return texts.some((text) => text !== undefined && namedRefsIn(text).length > 0);
}

/**
 * The models of a workspace, read only when one of the texts calls a schema by name: a check of
 * schemas that call none costs no read of the disk.
 */
export async function calledModels(
    root: string,
    workspaceId: string,
    texts: readonly (string | undefined)[],
): Promise<NamedSchemas> {
    return callsAModel(texts) ? readModelSchemas(root, workspaceId) : new Map();
}
