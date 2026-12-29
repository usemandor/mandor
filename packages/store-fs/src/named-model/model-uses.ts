import { itemFileMark } from '@mandor/schema';
import type { Document } from 'yaml';

import { entityOfPath, type FileEntity } from '../repo/entity-of-path.js';
import { nameInText } from '../repo/name-in-text.js';
import { type CallingFile, callingFiles } from './calling-files.js';

/**
 * A place a model is used: the thing of the workspace, by its name, and where inside it. A rename
 * rewrites the calls of a schema and leaves those of a script as they are.
 */
export type ModelUse = {
    entity: FileEntity;
    name: string;
    /** The method of the request that calls it, which tells apart two of one name. */
    mark?: string;
    at: string[];
    rewritten: boolean;
};

/** A file that is no request has no method: the key is left out. */
function markOf(document: Document): { mark?: string } {
    const mark = itemFileMark(document.toJS());

    return mark === undefined ? {} : { mark };
}

function usesIn({ path, text, document, calls, scripts }: CallingFile): ModelUse[] {
    const entity = entityOfPath(path);

    if (entity === null) {
        return [];
    }

    const use = { entity, name: nameInText(path, text), ...markOf(document) };

    return [
        { ...use, at: calls.map(({ at }) => at), rewritten: true },
        { ...use, at: scripts, rewritten: false },
    ].filter(({ at }) => at.length > 0);
}

/** The uses the files that call a model hold, a file at a time. */
export function usesOf(files: readonly CallingFile[]): ModelUse[] {
    return files.flatMap(usesIn);
}

/** Where a model, or any of several, is used: every item, connection and model that calls it. */
export async function modelUses(
    root: string,
    workspaceId: string,
    name: string | readonly string[],
): Promise<ModelUse[]> {
    return usesOf(await callingFiles(root, workspaceId, [name].flat()));
}
