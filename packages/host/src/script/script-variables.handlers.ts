import {
    CHANNELS,
    scriptsClearVariablesRequestSchema,
    scriptsDropVariableRequestSchema,
    scriptsReadVariablesRequestSchema,
} from '@mandor/ipc';
import { workspaceScriptPreviews } from '@mandor/runner';

import type { HandlerIpc } from '../ipc/handler-ipc.js';
import { rootedHandler } from '../ipc/rooted-handler.js';
import type { KeptScriptVariables } from './kept-script-variables.js';

/**
 * What scripts set in a workspace of the origin open: seen, forgotten whole, or let go by name.
 * The window gets previews and never a value.
 */
export function registerScriptVariablesHandlers(
    ipc: HandlerIpc,
    variables: KeptScriptVariables,
): () => void {
    const clear = rootedHandler(
        scriptsClearVariablesRequestSchema,
        async (_root, { workspaceId }, origin) => {
            await variables.opened;
            variables.clear({ origin, workspaceId });

            return {};
        },
    );
    const read = rootedHandler(
        scriptsReadVariablesRequestSchema,
        async (root, { workspaceId }, repo) => {
            // What the last run kept comes first: a window that asks before it is open would show
            // nothing until a send.
            await variables.opened;

            return {
                environments: await workspaceScriptPreviews({ root, repo }, workspaceId, variables),
            };
        },
    );
    const drop = rootedHandler(
        scriptsDropVariableRequestSchema,
        async (_root, { workspaceId, environmentId, name }, origin) => {
            await variables.opened;
            variables.drop({ origin, workspaceId, environmentId }, [name]);

            return {};
        },
    );

    ipc.handle(CHANNELS.scriptsClearVariables, (_event, raw) => clear(raw));
    ipc.handle(CHANNELS.scriptsReadVariables, (_event, raw) => read(raw));
    ipc.handle(CHANNELS.scriptsDropVariable, (_event, raw) => drop(raw));

    return () => {
        ipc.removeHandler(CHANNELS.scriptsClearVariables);
        ipc.removeHandler(CHANNELS.scriptsReadVariables);
        ipc.removeHandler(CHANNELS.scriptsDropVariable);
    };
}
