import type { Variable } from '@mandor/schema';
import { join } from 'node:path';

import { readEnvironment } from '../environment/read-environment.js';
import { readGlobals } from '../globals/read-globals.js';
import { entityOfPath } from './entity-of-path.js';
import { marksASecret } from './marks-a-secret.js';
import { readAnyText } from './read-any-text.js';
import { globalsFile } from './repo-path.js';
import { strayHoldsNoSecretValue } from './stray-secrets.js';

export function holdsSecretValue(variables: readonly Variable[]): boolean {
    return variables.some((variable) => variable.secret && variable.value !== '');
}

/**
 * Whether a file that does not read may be committed: not one that marks a variable as secret,
 * nor one the disk does not give, since neither says which of its values must stay here. A path
 * that is not there holds nothing, and its removal is committed as any other.
 */
export async function marksNoSecret(root: string, path: string): Promise<boolean> {
    try {
        const text = await readAnyText(join(root, path));

        return text === null || !marksASecret(text);
    } catch {
        return false;
    }
}

/** The variables of the two files whose secrets travel without their values, as they read. */
type Reader = (root: string) => Promise<readonly Variable[]>;

/** How to read a file that is an environment or the globals; `null` for any other file. */
function readerOf(path: string): Reader | null {
    const entity = entityOfPath(path);

    if (entity?.area === 'environment') {
        return async (root) =>
            (await readEnvironment(root, entity.workspaceId, entity.id)).variables;
    }

    return path === globalsFile('') ? async (root) => (await readGlobals(root)).variables : null;
}

/**
 * Whether a file can go to the history as it is on disk, without touching it: a value typed into
 * a secret never does, whether the file is an environment, the globals or a copy of either, and
 * whoever commits.
 */
export async function holdsNoSecretValue(root: string, path: string): Promise<boolean> {
    const read = readerOf(path);

    if (read === null) {
        return strayHoldsNoSecretValue(root, path);
    }

    const variables = await read(root).catch(() => null);

    return variables === null ? marksNoSecret(root, path) : !holdsSecretValue(variables);
}
