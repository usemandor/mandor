import { join } from 'node:path';

import {
    entityOfPath,
    nameInText,
    readFileText,
    workspaceFile,
    repoRelative,
} from '@mandor/store-fs';

/** The visible name of a file of the repo, read from disk; `''` when it has none or is gone. */
export async function nameOnDisk(root: string, path: string): Promise<string> {
    const entity = entityOfPath(path);

    // The order of the collections of a workspace has no name of its own: it goes by its workspace.
    if (entity?.area === 'collections' && entity.path === '') {
        return nameOnDisk(root, repoRelative(root, workspaceFile(root, entity.workspaceId)));
    }

    // The SDL of a schema is named by the file beside it.
    const named = path.replace(/\.graphql$/, '.yaml');
    const text = await readFileText(join(root, named)).catch(() => '');

    return nameInText(named, text);
}
