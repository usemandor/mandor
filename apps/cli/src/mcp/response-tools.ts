import { readResponse } from '@mandor/store-fs';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { deletedComponent, USED_BY } from './component-delete.js';
import { assertThere, componentAnswer } from './component-lookup.js';
import { FOLDER_OF_MODELS } from './create-models.js';
import { ANSWER_FIELDS } from './example-inputs.js';
import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { listedUses } from './model-uses-told.js';
import { savedResponse } from './response-changes.js';
import { findWorkspace } from './served-workspace.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';

const WORKSPACE = z.string().describe('The workspace, by its name or its id.');
const NAME = z.string().describe('The name of the shared response.');
const ALL_USES = z
    .boolean()
    .optional()
    .describe('Lists every request that calls it, not only the first 20.');

const GET_INPUT = toolArguments({ workspace: WORKSPACE, name: NAME, allUses: ALL_USES });

const SAVE_INPUT = toolArguments({
    workspace: WORKSPACE,
    name: NAME.describe(
        'Its name, new or one there is: letters, digits, ".", "_" and "-", never a dot first. A model may have the same.',
    ),
    folder: FOLDER_OF_MODELS.describe(
        'Of a new one: the folder of models it goes in, by its id. Absent: top.',
    ),
    expectedHash: z
        .string()
        .optional()
        .describe('To change one that is there: the hash get_response or the last write answered.'),
    newName: z.string().optional().describe('Renames it and every request that calls it.'),
    ...ANSWER_FIELDS,
    addTo: z
        .string()
        .optional()
        .describe('The id of a collection, folder or request: every request there calls it.'),
    allUses: ALL_USES,
});

const DELETE_INPUT = toolArguments({
    workspace: WORKSPACE,
    name: NAME,
    expectedHash: z.string().describe('The hash get_response or the last write answered.'),
    allUses: ALL_USES,
});

type ReadAsk = { workspace: string; name: string; allUses?: boolean | undefined };

/** One shared response whole, with the requests that call it. */
async function read(context: McpContext, ask: ReadAsk): Promise<object> {
    const found = await findWorkspace(context, ask.workspace);
    const { root } = found.repo;
    const workspaceId = found.workspace.id;
    const component = { kind: 'response' as const, name: ask.name };

    await assertThere(found, component);

    const { folder, ...answer } = await readResponse(root, workspaceId, ask.name);
    const uses = await USED_BY.response(root, workspaceId, ask.name);

    return {
        ...(await componentAnswer(root, workspaceId, component, folder)),
        ...answer,
        ...listedUses('usedBy', uses, ask.allUses),
    };
}

/** The tools of the answers many requests share. */
export function registerResponseTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'get_response',
        {
            title: 'Read a shared response',
            description:
                'One shared response of a workspace, by its name: status, body, headers, schema, hash and, when a request calls it, usedByCount and in usedBy the first 20 that do. list_models lists them among the models.',
            inputSchema: GET_INPUT,
            annotations: TOOL_HINTS.read,
        },
        async (input) => jsonResult(await read(context, input)),
    );
    server.registerTool(
        'save_response',
        {
            title: 'Save a shared response',
            description:
                'Makes or changes a shared response: an answer many requests give, such as the same 401, written once. A request calls it as one of its examples. Only the fields sent change. With addTo every request there calls it, in the same commit: added and had say how many did not and how many did. newName renames it in every request that calls it.',
            inputSchema: SAVE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await savedResponse(context, input)),
    );
    server.registerTool(
        'delete_response',
        {
            title: 'Delete a shared response',
            description:
                'Takes a shared response away, used or not: usedByCount says how many requests call it and usedBy lists the first 20, which keep the call and are told it is missing. The origin keeps it in its history.',
            inputSchema: DELETE_INPUT,
            annotations: TOOL_HINTS.remove,
        },
        async (input) => jsonResult(await deletedComponent(context, 'response', input)),
    );
}
