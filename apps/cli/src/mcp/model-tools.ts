import { readModel } from '@mandor/store-fs';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { deletedComponent } from './component-delete.js';
import { assertThere, componentAnswer } from './component-lookup.js';
import { createdModels, FOLDER_OF_MODELS } from './create-models.js';
import { toolArguments } from './input-schema.js';
import { JSON_TEXT } from './json-text.js';
import { listedLines } from './line-listing.js';
import type { McpContext } from './mcp-context.js';
import { updatedModel } from './model-changes.js';
import { listedUses, usedBy } from './model-uses-told.js';
import { findWorkspace } from './served-workspace.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';
import { MODEL_LINES } from './tree-lines.js';

const WORKSPACE = z.string().describe('The workspace, by its name or its id.');
const NAME = z.string().describe('The name of the model, as list_models gives it.');
const SCHEMA = JSON_TEXT.describe(
    'Its JSON Schema, or its text. Another model is called by its name alone: {"$ref": "Order"}.',
);
const ALL_USES = z
    .boolean()
    .optional()
    .describe('Lists every place that calls it, not only the first 20.');
const TARGET = {
    workspace: WORKSPACE,
    name: NAME,
    expectedHash: z
        .string()
        .describe('The hash get_model, list_models or the last write answered.'),
    allUses: ALL_USES,
};

const NEW_MODEL = z.strictObject({
    name: z
        .string()
        .describe('Unique in the workspace: letters, digits, ".", "_" and "-", never a dot first.'),
    schema: SCHEMA,
    description: z.string().optional(),
    folder: FOLDER_OF_MODELS,
});

const CREATE_INPUT = toolArguments({
    workspace: WORKSPACE,
    folder: FOLDER_OF_MODELS,
    models: z.array(NEW_MODEL).min(1),
});
const UPDATE_INPUT = toolArguments({
    ...TARGET,
    schema: SCHEMA.optional(),
    description: z.string().optional().describe('An empty text takes the description away.'),
    newName: z
        .string()
        .optional()
        .describe('Renames it and every schema that calls it by the old name.'),
});
const DELETE_INPUT = toolArguments(TARGET);
const GET_INPUT = toolArguments({ workspace: WORKSPACE, name: NAME, allUses: ALL_USES });

type ReadAsk = { workspace: string; name: string; allUses?: boolean | undefined };

/** One model whole, with where it is called from. */
async function read(context: McpContext, ask: ReadAsk): Promise<object> {
    const { workspace: written, name, allUses } = ask;
    const found = await findWorkspace(context, written);
    const { root } = found.repo;
    const workspaceId = found.workspace.id;

    const component = { kind: 'model' as const, name };

    await assertThere(found, component);

    const { description, schema } = await readModel(root, workspaceId, name);
    const uses = await usedBy(root, workspaceId, name);

    return {
        ...(await componentAnswer(root, workspaceId, component)),
        ...(description === undefined ? {} : { description }),
        schema,
        ...listedUses('usedBy', uses, allUses),
    };
}

/** The tools that read the models of a workspace. */
function registerModelReadTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'list_models',
        {
            title: 'List models',
            description:
                'The models of a workspace, JSON Schemas with a name that any schema calls with {"$ref": "Name"}: nested in their folders and in their order, each with its id, name, description and the hash update_model asks for. Shared responses are filed with them, each with response, the status it answers with: get_response reads one. A folder has its id, title and what it holds as models.',
            inputSchema: toolArguments({ workspace: WORKSPACE }),
            annotations: TOOL_HINTS.read,
        },
        async ({ workspace }) =>
            jsonResult(await listedLines(await findWorkspace(context, workspace), MODEL_LINES)),
    );
    server.registerTool(
        'get_model',
        {
            title: 'Read a model',
            description:
                'One model of a workspace, by its name: its schema, description, hash and, when something calls it, usedByCount and in usedBy the first 20 requests, messages and models that do.',
            inputSchema: GET_INPUT,
            annotations: TOOL_HINTS.read,
        },
        async (input) => jsonResult(await read(context, input)),
    );
}

/** The tools that read and write the models of a workspace. */
export function registerModelTools(server: McpServer, context: McpContext): void {
    registerModelReadTools(server, context);
    server.registerTool(
        'create_models',
        {
            title: 'Create models',
            description:
                'Makes one or many models at once, in one commit: the types of an API go in one call, and they may call each other in any order. A schema that does not read is saved and told in schemaErrors, and a name it calls that no model has in missingModels. A name already taken creates none. Folders are made first with create_folder under <workspace id>/_models.',
            inputSchema: CREATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await createdModels(context, input)),
    );
    server.registerTool(
        'update_model',
        {
            title: 'Update a model',
            description:
                'Changes only what is sent: the schema, the description or, with newName, the name. A rename rewrites every schema that calls the model (renamed says how many) and leaves scripts as they are: reviewCount says how many still write the old name and review lists the first 20. A new schema also tells the examples that stop meeting it: brokenExamplesCount and in brokenExamples the first 20, each with its request or message, where in it and the fields that differ.',
            inputSchema: UPDATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await updatedModel(context, input)),
    );
    server.registerTool(
        'delete_model',
        {
            title: 'Delete a model',
            description:
                'Takes a model away, used or not: usedByCount says how many call it and usedBy lists the first 20, left as they were. The origin keeps it in its history.',
            inputSchema: DELETE_INPUT,
            annotations: TOOL_HINTS.remove,
        },
        async (input) => jsonResult(await deletedComponent(context, 'model', input)),
    );
}
