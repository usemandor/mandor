import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { EnvironmentPlace } from '@mandor/runner';

import type { CliIo } from '../cli/cli-io.js';
import { UsageError } from '../cli/usage-error.js';
import { APP_LABELS, APP_OF_KIND } from '../repos/app-names.js';
import { knownRepos } from '../repos/known-repos.js';
import { type FoundWorkspace, repoWorkspaces } from '../repos/repo-workspaces.js';
import { runEnvironment } from '../run/run-environment.js';
import { runValues } from '../run/run-values.js';
import { type HostHint, hostHint, RUN_WORDS } from '../run/unresolved-host.js';
import { handedValues } from '../values/handed-values.js';
import type { SendOptions } from './send-options.js';

/** What a loose send is asked to resolve with. */
export type PlaceAsk = {
    /** The environment, by name or id; null for the default. Only a workspace has any. */
    environment: string | null;
    /** `name=value`, as a person handed them. */
    vars: readonly string[];
    /** The variables of the process, as far as they may be read. */
    env: Readonly<Record<string, string | undefined>>;
    /** What an agent asked for, above what the person handed. */
    agent?: Readonly<Record<string, string>> | undefined;
    words: typeof RUN_WORDS;
    /** How to name a workspace on this surface. */
    join: string;
};

/** Where a loose send resolves: its place, the ids it goes by and what drops it. */
export type SendPlace = {
    place: Pick<EnvironmentPlace, 'root' | 'repo' | 'readSecret' | 'handed'>;
    workspaceId: string;
    environmentId: string | null;
    variables: Record<string, string>;
    host: HostHint;
    drop: () => Promise<void>;
};

/** A workspace of Request by its name or id; two are never guessed between. */
function namedWorkspace(found: readonly FoundWorkspace[], written: string): FoundWorkspace {
    const named = found.filter(
        ({ workspace }) =>
            workspace.kind === 'sync' && (workspace.name === written || workspace.id === written),
    );
    const [only] = named;

    if (only === undefined) {
        throw new UsageError(
            `No workspace of ${APP_LABELS[APP_OF_KIND.sync]} is named "${written}". Run "mandor ls" to see what there is.`,
        );
    }

    if (named.length > 1) {
        const ids = named.map(({ workspace, repo }) => `${workspace.id} (${repo.origin})`);

        throw new UsageError(
            `"${written}" names ${String(named.length)} workspaces. Name one by its id, with ` +
                `--origin too when two share it: ${ids.join(', ')}.`,
        );
    }

    return only;
}

export async function workspacePlace(found: FoundWorkspace, ask: PlaceAsk): Promise<SendPlace> {
    const { env, vars, agent } = ask;
    const resolved = await runEnvironment(found, ask.environment);
    const { environment } = resolved;
    const values = await runValues({ found, environment, vars, env, agent });
    const { root, id } = found.repo;

    return {
        place: { root, repo: id, readSecret: values.readSecret, handed: values.handed },
        workspaceId: found.workspace.id,
        environmentId: resolved.chosen,
        variables: values.variables,
        host: hostHint(resolved, ask.words),
        drop: () => Promise.resolve(),
    };
}

/** With no workspace there is nothing to read: an empty folder stands where one would. */
export async function loosePlace({ vars, agent, words, join: name }: PlaceAsk): Promise<SendPlace> {
    const handed = handedValues({ vars, env: {}, declared: [] });
    const root = await mkdtemp(join(tmpdir(), 'mandor-send-'));

    return {
        place: { root, repo: 'local', readSecret: () => Promise.resolve(null), handed },
        workspaceId: 'send',
        environmentId: null,
        variables: { ...agent },
        host: { ...words, chosen: null, available: [], join: name },
        drop: () => rm(root, { recursive: true, force: true }),
    };
}

/** The place the options of `mandor send` name. */
export async function sendPlace(io: CliIo, options: SendOptions): Promise<SendPlace> {
    const { workspace, repos, origin, env: environment, vars } = options;
    const ask = {
        environment,
        vars,
        env: io.env,
        words: RUN_WORDS,
        join: 'pass --workspace <name>',
    };

    if (workspace === null) {
        if (environment !== null) {
            throw new UsageError(
                '--env names an environment of a workspace: pass --workspace too.',
            );
        }

        return loosePlace(ask);
    }

    const known = await knownRepos({ appData: io.appData, apps: ['request'], repos, origin });

    return workspacePlace(namedWorkspace(await repoWorkspaces(known, io.err), workspace), ask);
}
