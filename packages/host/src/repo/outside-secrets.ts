import { environmentSecretKey } from '@mandor/runner';
import type { ChangedEntity, Variable } from '@mandor/schema';
import {
    entityOfPath,
    keepSecrets,
    readEnvironment,
    readGlobals,
    readTextOrNull,
    writeEnvironment,
    writeGlobals,
} from '@mandor/store-fs';
import { globalsSecretKey } from '@mandor/vars';
import { join } from 'node:path';

import { keepSecretsAt } from '../secret/keep-environment-secrets.js';
import { hasPendingCommit } from './commit-scheduler.js';
import { marksASecret } from './marks-a-secret.js';

/** Where the values of the secrets of an origin go: the store of this machine, under the origin. */
export type SecretsHome = { userDataDir: string; repo: string };

/** A file whose secrets travel without their values, as read, and how to take them out of it. */
type Spot = {
    variables: readonly Variable[];
    /** Keeps every secret value in the store first, and only then rewrites the file without them. */
    takeOut: () => Promise<void>;
};

type SpotOf = (root: string, entity: ChangedEntity, home: SecretsHome) => Promise<Spot | null>;

function holdsSecretValue(variables: readonly Variable[]): boolean {
    return variables.some((variable) => variable.secret && variable.value !== '');
}

async function environmentSpot(
    root: string,
    entity: ChangedEntity,
    home: SecretsHome,
): Promise<Spot | null> {
    if (entity.area !== 'environment') {
        return null;
    }

    const { workspaceId, id: environmentId } = entity;
    const environment = await readEnvironment(root, workspaceId, environmentId);
    const keep = keepSecretsAt({
        userDataDir: home.userDataDir,
        root,
        keyOf: (name) =>
            environmentSecretKey({ repo: home.repo, workspaceId, environmentId }, name),
    });

    return {
        variables: environment.variables,
        takeOut: () => writeEnvironment(root, workspaceId, environment, keep),
    };
}

async function globalsSpot(root: string, _entity: ChangedEntity, home: SecretsHome): Promise<Spot> {
    const globals = await readGlobals(root);
    const keep = keepSecretsAt({
        userDataDir: home.userDataDir,
        root,
        keyOf: (name) => globalsSecretKey(home.repo, name),
    });

    return {
        variables: globals.variables,
        takeOut: async () => {
            await keepSecrets(keep, globals);
            await writeGlobals(root, globals);
        },
    };
}

/** The two files whose secrets travel without their values. */
const SPOTS: Partial<Record<ChangedEntity['area'], SpotOf>> = {
    environment: environmentSpot,
    globals: globalsSpot,
};

/**
 * Whether a file that does not read may be committed: not one that marks a variable as secret,
 * nor one the disk does not give, since neither says which of its values must stay here. A path
 * that is not there holds nothing, and its removal is committed as any other.
 */
async function marksNoSecret(root: string, path: string): Promise<boolean> {
    try {
        const text = await readTextOrNull(join(root, path));

        return text === null || !marksASecret(text);
    } catch {
        return false;
    }
}

/**
 * Makes a file written outside the app fit to commit. A value someone typed into a secret of an
 * environment or of the globals goes to the store of the system, and the file is rewritten without
 * it, as a save of the window does: it is the one thing that never reaches the origin, whoever
 * wrote it. Answers whether the path may be committed. A file that does not read as what it claims
 * to be and marks a variable as secret stays out of every commit until it reads, and so does a
 * value the store could not take: each waits for the next edit.
 *
 * Runs in the turn of the repo, as the commit of the path does.
 */
export async function takeOutSecretValues(
    root: string,
    path: string,
    home: SecretsHome,
): Promise<boolean> {
    const entity = entityOfPath(path);
    const spotOf = entity === null ? undefined : SPOTS[entity.area];

    if (entity === null || spotOf === undefined) {
        return true;
    }

    const spot = await spotOf(root, entity, home).catch(() => null);

    if (spot === null) {
        return marksNoSecret(root, path);
    }

    if (!holdsSecretValue(spot.variables)) {
        return true;
    }

    try {
        await spot.takeOut();

        return true;
    } catch {
        return false;
    }
}

/**
 * The ones of `paths` that may be committed now: an edit of the app waiting for its calm commits
 * its path already, under its own name, and a value typed into a secret leaves its file first.
 */
export async function committable(
    root: string,
    paths: readonly string[],
    home: SecretsHome,
): Promise<string[]> {
    const kept: string[] = [];

    for (const path of paths) {
        if (!hasPendingCommit(root, path) && (await takeOutSecretValues(root, path, home))) {
            kept.push(path);
        }
    }

    return kept;
}
