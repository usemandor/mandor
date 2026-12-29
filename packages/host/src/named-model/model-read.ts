import { join } from 'node:path';

import type { ModelRead } from '@mandor/ipc';
import { componentRepoPath, readModel, readTextOrNull } from '@mandor/store-fs';

import { rememberText } from '../repo/known-texts.js';

/**
 * A model as the window gets it. The text of the file is noted first, so a write made over what
 * was read is laid over whatever changed since instead of on top of it.
 */
export async function readAndRemember(
    root: string,
    workspaceId: string,
    name: string,
): Promise<ModelRead> {
    const path = componentRepoPath(root, workspaceId, { kind: 'model', name });
    const text = await readTextOrNull(join(root, path));
    const model = await readModel(root, workspaceId, name);

    rememberText(root, path, text);

    return model;
}
