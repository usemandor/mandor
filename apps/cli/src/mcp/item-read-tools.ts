import { collectionItemFields, effectiveItemKind, parseCollectionItem } from '@mandor/schema';
import { fileExists, isFolder, itemFile, readHashed } from '@mandor/store-fs';
import type { CallToolResult, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { type Address, EVERY_WORKSPACE, idAddress } from '../address/address.js';
import { addressTargets } from '../address/address-targets.js';
import { listingOf } from '../list/listing.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { unreadableField, unreadableFiles } from '../repos/unreadable-files.js';
import { itemFieldNames } from './item-field-names.js';
import { toolArguments } from './input-schema.js';
import { type McpContext, servedWorkspaces } from './mcp-context.js';
import { findNode } from './node-place.js';
import { FIELDS_DESCRIPTION, pickedFields } from './picked-fields.js';
import { servedWorkspace } from './served-workspace.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';

const LIST_INPUT = toolArguments({
    workspace: z
        .string()
        .optional()
        .describe('The workspace, by its name or its id. Absent lists every workspace.'),
    under: z
        .string()
        .optional()
        .describe('The id of a collection or folder: only what is under it is listed.'),
});

type ListInput = z.infer<typeof LIST_INPUT>;

/** Where a listing looks: under a node, in one workspace, or everywhere. */
function scopeOf(
    found: readonly FoundWorkspace[],
    { workspace, under }: ListInput,
): { found: FoundWorkspace[]; address: Address } {
    if (under !== undefined) {
        return { found: [...found], address: idAddress(under) };
    }

    if (workspace !== undefined) {
        return { found: [servedWorkspace(found, workspace)], address: EVERY_WORKSPACE };
    }

    return { found: [...found], address: EVERY_WORKSPACE };
}

async function items(context: McpContext, input: ListInput): Promise<CallToolResult> {
    const scope = scopeOf(await servedWorkspaces(context), input);
    const targets = await addressTargets(scope.found, scope.address);
    const reached = targets.some(({ places }) => places.some(({ nodes }) => nodes.length > 0));

    if (input.under !== undefined && !reached) {
        throw new Error(
            `Nothing has the id "${input.under}". list_items without "under" lists it all.`,
        );
    }

    const unreadable = targets.flatMap(({ found, warnings }) =>
        unreadableFiles(found.repo.root, warnings).map((each) => ({
            origin: found.repo.origin,
            workspace: found.workspace.id,
            ...each,
        })),
    );

    return jsonResult({ origins: listingOf(targets), ...unreadableField(unreadable) });
}

const GET_INPUT = toolArguments({
    id: z
        .string()
        .describe(
            'The id of a request, message or GraphQL operation, as list_items gives it: not a folder, which get_folder reads.',
        ),
    fields: z.array(z.string()).optional().describe(FIELDS_DESCRIPTION),
});

async function item(
    context: McpContext,
    { id, fields }: z.infer<typeof GET_INPUT>,
): Promise<CallToolResult> {
    const { found, path } = await findNode(context, id);
    const file = itemFile(found.repo.root, found.workspace.id, path);

    if (await isFolder(found.repo.root, found.workspace.id, path)) {
        throw new Error(`"${id}" is a folder: list_items with under "${id}" lists what it holds.`);
    }

    if (!(await fileExists(file))) {
        throw new Error(`No item has the id "${id}". list_items gives the ids there are.`);
    }

    const { value, hash } = await readHashed(file, parseCollectionItem);

    const valid = itemFieldNames(effectiveItemKind(value.kind, value.body));
    const held = collectionItemFields(value);

    return jsonResult({ id, hash, item: pickedFields(held, fields, valid) });
}

/** The tools that read the collections of a workspace: its tree, and one item whole. */
export function registerItemReadTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'list_items',
        {
            title: 'List collections and items',
            description:
                'The tree of collections, folders and items (requests in Request, messages and GraphQL operations in Realtime) by origin and workspace. Each node has the id the other tools take; an item has its kind and method mark, and `direction: "incoming"` when it is a message the server sends.',
            inputSchema: LIST_INPUT,
            annotations: TOOL_HINTS.read,
        },
        (input) => items(context, input),
    );
    server.registerTool(
        'get_item',
        {
            title: 'Read an item',
            description:
                'One request, message or GraphQL operation whole, as its file holds it, with its hash: update_request, update_message, update_graphql_operation and delete_items ask for that hash, so read right before you change. A message the server sends holds `direction: "incoming"`.',
            inputSchema: GET_INPUT,
            annotations: TOOL_HINTS.read,
        },
        (input) => item(context, input),
    );
}
