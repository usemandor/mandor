import { createOrigin, newId, splitOriginUrl } from '@mandor/schema';
import { originRootBeside, rememberOrigin, type StoredOrigin } from '@mandor/store-fs';

import { defaultRepoRoot } from '../repo/default-repo-root.js';

import { originSecretKey } from './origin-secret-key.js';
import { storeSecret } from './secret-store.js';

export type AddOriginDeps = {
    repoFolder: string;
    userDataDir: string;
};

export type AddOriginInput = {
    name: string;
    url: string;
};

/**
 * Records an origin the user named. The url is split first: a token embedded in it goes to the
 * store of the system under the id of the origin, and only the clean url is written to disk.
 */
export async function addOrigin(deps: AddOriginDeps, input: AddOriginInput): Promise<StoredOrigin> {
    const split = splitOriginUrl(input.url);
    const origin = createOrigin({ id: newId(), name: input.name, url: split.url });
    const root = originRootBeside(defaultRepoRoot(deps.repoFolder), origin.id);
    const stored: StoredOrigin = { ...origin, root };

    if (split.token !== undefined) {
        await storeSecret(deps.userDataDir, originSecretKey(origin.id), split.token);
    }

    await rememberOrigin(deps.userDataDir, stored);

    return stored;
}
