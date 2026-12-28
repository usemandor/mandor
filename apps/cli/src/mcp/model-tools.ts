import { readModel } from '@mandor/store-fs';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { createdModels, FOLDER_OF_MODELS } from './create-models.js';
import { toolArguments } from './input-schema.js';
import { listedLines } from './line-listing.js';
import type { McpContext } from './mcp-context.js';
import { deletedModel, updatedModel } from './model-changes.js';
import { assertModelThere, modelAnswer } from './model-lookup.js';
import { usedBy } from './model-uses-told.js';
import { findWorkspace } from './served-workspace.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';
import { MODEL_LINES } from './tree-lines.js';

const WORKSPACE = z.string().describe('The workspace, by its name or its id.');
const NAME = z.string().describe('The name of the model, as list_models gives it.');
const SCHEMA = z
    .string()
    .describe(
        'Its JSON Schema, as text. Another model is called by its name alone: {"$ref": "Order"}.',
    );
const TARGET = {
    workspace: WORKSPACE,
    name: NAME,
    expectedHash: z
        .string()
        .describe('The hash get_model, list_models or the last write answered.'),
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

/** One model whole, with where it is called from. */
async function read(context: McpContext, written: string, name: string): Promise<object> {
    const found = await findWorkspace(context, written);
    const { root } = found.repo;
    const workspaceId = found.workspace.id;

    await assertModelThere(found, name);

    const { description, schema } = await readModel(root, workspaceId, name);
    const uses = await usedBy(root, workspaceId, name);

    return {
        ...(await modelAnswer(root, workspaceId, name)),
        ...(description === undefined ? {} : { description }),
        schema,
        ...(uses.length === 0 ? {} : { usedBy: uses }),
    };
}

/** The tools that read the models of a workspace. */
function registerModelReadTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'list_models',
        {
            title: 'List models',
            description:
                'The models of a workspace, JSON Schemas with a name that any schema calls with {"$ref": "Name"}: nested in their folders and in their order, each with its id, name, description and the hash update_model asks for. A folder has its id, title and what it holds as models.',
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
                'One model of a workspace, by its name: its schema, description, hash and, in usedBy, the requests, messages and models that call it.',
            inputSchema: toolArguments({ workspace: WORKSPACE, name: NAME }),
            annotations: TOOL_HINTS.read,
        },
        async ({ workspace, name }) => jsonResult(await read(context, workspace, name)),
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
                'Changes only what is sent: the schema, the description or, with newName, the name. A rename rewrites every schema that calls the model (renamed says how many) and leaves scripts as they are: review lists those that still write the old name.',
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
                'Takes a model away, used or not: usedBy lists what calls it, left as it was. The origin keeps it in its history.',
            inputSchema: DELETE_INPUT,
            annotations: TOOL_HINTS.remove,
        },
        async (input) => jsonResult(await deletedModel(context, input)),
    );
}
