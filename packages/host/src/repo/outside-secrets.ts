import { environmentSecretKey } from '@mandor/runner';
import type { ChangedEntity, Variable } from '@mandor/schema';
import {
    entityOfPath,
    holdsNoSecretValue,
    holdsSecretValue,
    keepSecrets,
    marksNoSecret,
    readEnvironment,
    readGlobals,
    writeEnvironment,
    writeGlobals,
} from '@mandor/store-fs';
import { globalsSecretKey } from '@mandor/vars';

import { keepSecretsAt } from '../secret/keep-environment-secrets.js';
import { announceHeldBack } from './commit-events.js';
import { hasPendingCommit } from './commit-scheduler.js';

/** Where the values of the secrets of an origin go: the store of this machine, under the origin. */
export type SecretsHome = { userDataDir: string; repo: string };

/** A file whose secrets travel without their values, as read, and how to take them out of it. */
type Spot = {
    variables: readonly Variable[];
    /**
     * Keeps every secret value in the store first, and only then rewrites the file without them.
     * `null` for a copy of an environment: rewriting it would write over the one it copies.
     */
    takeOut: (() => Promise<void>) | null;
};

type SpotOf = (root: string, entity: ChangedEntity, home: SecretsHome) => Promise<Spot | null>;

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

    // Named after another id than the one it carries: somebody copied that environment.
    if (environment.id !== environmentId) {
        return { variables: environment.variables, takeOut: null };
    }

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

/** A file nothing rewrites: it goes as it is or stays out, and the person hears which. */
async function strayGoes(root: string, path: string): Promise<boolean> {
    const goes = await holdsNoSecretValue(root, path);

    announceHeldBack(root, path, !goes);

    return goes;
}

/**
 * Makes a file written outside the app fit to commit. A value someone typed into a secret of an
 * environment or of the globals goes to the store of the system, and the file is rewritten without
 * it, as a save of the window does: it is the one thing that never reaches the origin, whoever
 * wrote it. Answers whether the path may be committed. A file that does not read as what it claims
 * to be and marks a variable as secret stays out of every commit until it reads, and so does a
 * value the store could not take: each waits for the next edit. Any other file that holds such a
 * value, a copy made by hand included, is left as it is and out of the history, and said so.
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
        return strayGoes(root, path);
    }

    const spot = await spotOf(root, entity, home).catch(() => null);

    if (spot === null) {
        return marksNoSecret(root, path);
    }

    if (!holdsSecretValue(spot.variables)) {
        return true;
    }

    if (spot.takeOut === null) {
        return strayGoes(root, path);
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
