import {
    CHANNELS,
    scriptsClearVariablesRequestSchema,
    scriptsDropVariableRequestSchema,
    scriptsReadVariablesRequestSchema,
    success,
    type Empty,
    type Result,
    type ScriptsDropVariableRequest,
    type ScriptVariablePreview,
} from '@mandor/ipc';
import { workspaceScriptPreviews } from '@mandor/runner';

import { checkedRequest } from '../ipc/checked-request.js';
import { failureOf } from '../ipc/failure-of.js';
import type { HandlerIpc } from '../ipc/handler-ipc.js';
import { activeRepo } from '../origin/active-repo.js';
import type { KeptScriptVariables } from './kept-script-variables.js';

function clearVariables(variables: KeptScriptVariables, workspaceId: string): Result<Empty> {
    const repo = activeRepo();

    if (!repo.ok) {
        return repo;
    }

    variables.clear({ origin: repo.value.id, workspaceId });

    return success({});
}

/** Waits for what the last run kept: a window that asks first would show nothing until a send. */
async function readVariables(
    variables: KeptScriptVariables,
    workspaceId: string,
): Promise<Result<{ environments: Record<string, ScriptVariablePreview[]> }>> {
    const repo = activeRepo();

    if (!repo.ok) {
        return repo;
    }

    const { id, root } = repo.value;

    await variables.opened;

    try {
        const place = { root, repo: id };

        return success({
            environments: await workspaceScriptPreviews(place, workspaceId, variables),
        });
    } catch (error) {
        return failureOf(error);
    }
}

function dropVariable(
    variables: KeptScriptVariables,
    { workspaceId, environmentId, name }: ScriptsDropVariableRequest,
): Result<Empty> {
    const repo = activeRepo();

    if (!repo.ok) {
        return repo;
    }

    variables.drop({ origin: repo.value.id, workspaceId, environmentId }, [name]);

    return success({});
}

/**
 * What scripts set in a workspace of the origin open: seen, forgotten whole, or let go by name.
 * The window gets previews and never a value.
 */
export function registerScriptVariablesHandlers(
    ipc: HandlerIpc,
    variables: KeptScriptVariables,
): () => void {
    ipc.handle(CHANNELS.scriptsClearVariables, (_event, raw) => {
        const request = checkedRequest(scriptsClearVariablesRequestSchema, raw);

        return Promise.resolve(
            request.ok ? clearVariables(variables, request.value.workspaceId) : request,
        );
    });
    ipc.handle(CHANNELS.scriptsReadVariables, async (_event, raw) => {
        const request = checkedRequest(scriptsReadVariablesRequestSchema, raw);

        return request.ok ? readVariables(variables, request.value.workspaceId) : request;
    });
    ipc.handle(CHANNELS.scriptsDropVariable, (_event, raw) => {
        const request = checkedRequest(scriptsDropVariableRequestSchema, raw);

        return Promise.resolve(request.ok ? dropVariable(variables, request.value) : request);
    });

    return () => {
        ipc.removeHandler(CHANNELS.scriptsClearVariables);
        ipc.removeHandler(CHANNELS.scriptsReadVariables);
        ipc.removeHandler(CHANNELS.scriptsDropVariable);
    };
}
