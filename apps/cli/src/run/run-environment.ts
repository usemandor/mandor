import { basename } from 'node:path';

import { effectiveEnvironment, type Environment } from '@mandor/schema';
import { listEnvironments, type LoadWarning } from '@mandor/store-fs';

import { UsageError } from '../cli/usage-error.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { reasonOf } from '../repos/unreadable-files.js';

/** The environment a run resolves against: the one written with `--env`, or none chosen (null). */
export type RunEnvironment = {
    chosen: string | null;
    environment: Environment | null;
    /** The names of the environments of the workspace, to tell which there are. */
    available: string[];
};

type Listed = { environments: Environment[]; warnings: LoadWarning[] };

function listed(environments: readonly Environment[]): string {
    return environments.length === 0 ? 'none' : environments.map((each) => each.name).join(', ');
}

/**
 * The environment files that cannot be read, each by its file and why: a file broken by hand or
 * by a bad merge is not "no such environment", and the person is told which one to mend.
 */
function unreadable(warnings: readonly LoadWarning[]): string {
    return warnings
        .map(({ path, message }) => ` ${basename(path)} cannot be read: ${reasonOf(message)}.`)
        .join('');
}

/** An environment by its name, or else by its id; two with the name are never guessed between. */
function writtenEnvironment({ environments, warnings }: Listed, written: string): Environment {
    const byName = environments.filter((each) => each.name === written);
    const byId = environments.find((each) => each.id === written);
    const [only] = byName;

    if (byName.length > 1) {
        const ids = byName.map((each) => each.id).join(', ');

        throw new UsageError(
            `Two environments are named "${written}". Pass one by its id: ${ids}.`,
        );
    }

    if (only !== undefined) {
        return only;
    }

    if (byId === undefined) {
        throw new UsageError(
            `No environment is named "${written}". The workspace has: ${listed(environments)}.${unreadable(warnings)}`,
        );
    }

    return byId;
}

/**
 * The environment of a run. With none written the run takes the default of the workspace, as
 * the app does when none is chosen, and the run itself works that out: the CLI only reads it.
 */
export async function runEnvironment(
    found: FoundWorkspace,
    written: string | null,
): Promise<RunEnvironment> {
    const read = await listEnvironments(found.repo.root, found.workspace.id);
    const fallback = effectiveEnvironment(null, found.workspace);
    const available = read.environments.map((each) => each.name);

    if (written !== null) {
        const environment = writtenEnvironment(read, written);

        return { chosen: environment.id, environment, available };
    }

    return {
        chosen: null,
        environment: read.environments.find((each) => each.id === fallback) ?? null,
        available,
    };
}
