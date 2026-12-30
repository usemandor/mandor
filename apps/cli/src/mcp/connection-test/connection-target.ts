import {
    type ConnectionScriptDeps,
    type EnvironmentPlace,
    type OAuthAccess,
    scriptPlaceOf,
    scriptVariablesHolding,
} from '@mandor/runner';
import type { WsOpenRequest } from '@mandor/ipc';
import { type Connection, openFieldsOf, parseConnection } from '@mandor/schema';
import { connectionFile, fileExists, listEnvironments, readHashed } from '@mandor/store-fs';

import type { FoundWorkspace } from '../../repos/repo-workspaces.js';
import { runEnvironment, type RunEnvironment } from '../../run/run-environment.js';
import { runValues } from '../../run/run-values.js';
import { type HostHint, hostHint, TOOL_WORDS } from '../../run/unresolved-host.js';
import { type ExecuteContext, executeDeps } from '../agent-run.js';
import { servedWorkspaces } from '../mcp-context.js';
import { connectionIdPlace } from '../node-place.js';
import type { TestInput } from './test-input.js';
import type { HintReader } from '../../run/secrets-hint.js';
import { readerOf } from '../withheld-view.js';

/** A saved connection with everything its open resolves against. */
export type Target = {
    found: FoundWorkspace;
    connection: Connection;
    open: WsOpenRequest;
    environment: string | null;
    place: EnvironmentPlace;
    scripts: ConnectionScriptDeps;
    oauth: OAuthAccess;
    host: HostHint;
    /** Who reads what the test says of a secret that stayed. */
    reader: HintReader;
};

async function savedConnection(context: ExecuteContext, id: string) {
    const { found, path } = connectionIdPlace(await servedWorkspaces(context), id);
    const file = connectionFile(found.repo.root, found.workspace.id, path);

    if (!(await fileExists(file))) {
        throw new Error(`No connection has the id "${id}". list_connections gives their ids.`);
    }

    const { value } = await readHashed(file, parseConnection);

    return { found, connection: value };
}

/** The environment written, else the one the connection holds, as the app opens it. */
async function environmentOf(
    found: FoundWorkspace,
    connection: Connection,
    written: string | undefined,
): Promise<RunEnvironment> {
    if (written !== undefined) {
        return runEnvironment(found, written);
    }

    const { environments } = await listEnvironments(found.repo.root, found.workspace.id);
    const own = environments.find((each) => each.id === connection.environmentId);

    return runEnvironment(found, own?.id ?? null);
}

/**
 * What a test of a connection dials and resolves against. The values of the call go where the
 * values of a script do: a destination they move gets no secret and no token.
 */
export async function connectionTarget(context: ExecuteContext, input: TestInput): Promise<Target> {
    const { found, connection } = await savedConnection(context, input.id);
    const resolved = await environmentOf(found, connection, input.environment);
    const { chosen, environment } = resolved;
    const host = hostHint(resolved, TOOL_WORDS);
    const env = context.allow.secretsEnv ? context.io.env : {};
    const values = await runValues({ found, environment, vars: [], env, agent: input.variables });
    const place = {
        root: found.repo.root,
        repo: found.repo.id,
        readSecret: values.readSecret,
        handed: values.handed,
        asked: input.variables,
    };
    const at = { workspaceId: found.workspace.id, environmentId: chosen };
    const variables = scriptVariablesHolding(await scriptPlaceOf(place, at), values.variables);

    if (variables === null) {
        throw new Error('"variables" holds more than one send takes: send fewer or shorter ones.');
    }

    const { scripts, logger, networkFor, oauth } = executeDeps(context, host, () => undefined);

    return {
        found,
        connection,
        open: { connectionId: connection.id, ...at, ...openFieldsOf(connection) },
        environment: environment?.name ?? null,
        place,
        scripts: { scripts, logger, networkFor, scriptVariables: variables },
        oauth,
        host,
        reader: readerOf(context),
    };
}
