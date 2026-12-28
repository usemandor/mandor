import { modelsCalledBy } from '@mandor/runner';
import { collectionItemFields, effectiveItemKind, parseCollectionItem } from '@mandor/schema';
import { fileExists, isFolder, itemFile, readHashed } from '@mandor/store-fs';
import type { CallToolResult, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { type Address, EVERY_WORKSPACE, idAddress } from '../address/address.js';
import { addressTargets } from '../address/address-targets.js';
import { cappedListing } from '../list/capped-listing.js';
import { listingOf } from '../list/listing.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { unreadableField, unreadableFiles } from '../repos/unreadable-files.js';
import { itemCurl, leftOutNotes } from '../send/item-curl.js';
import { inheritedResponses } from './inherited-responses.js';
import { itemFieldNames } from './item-field-names.js';
import { toolArguments } from './input-schema.js';
import { type McpContext, servedWorkspaces } from './mcp-context.js';
import { findNode, isNodeId, type NodePlace, writtenNodePlace } from './node-place.js';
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

/** The id of what "under" names, by its id or by the names `mandor run` takes. */
async function underId(found: readonly FoundWorkspace[], under: string): Promise<string> {
    if (isNodeId(found, under)) {
        return under;
    }

    return (await writtenNodePlace(found, under)).id;
}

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
    const found = await servedWorkspaces(context);
    const under = input.under === undefined ? undefined : await underId(found, input.under);
    const scope = scopeOf(found, { ...input, under });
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

    const listed = listingOf(targets);
    // A listing of one node is what a person asked for by its id: it comes whole.
    const shown = input.under === undefined ? cappedListing(listed) : { origins: listed };

    return jsonResult({ ...shown, ...unreadableField(unreadable) });
}

const GET_INPUT = toolArguments({
    id: z
        .string()
        .describe(
            'The id of a request, message or GraphQL operation, as list_items gives it: not a folder, which get_folder reads.',
        ),
    fields: z.array(z.string()).optional().describe(FIELDS_DESCRIPTION),
    as: z
        .enum(['curl'])
        .optional()
        .describe('Answers a request of Request as a curl command instead of its fields.'),
    environment: z
        .string()
        .optional()
        .describe('With "as": the environment, by name or id. Absent takes the default one.'),
});

type GetInput = z.infer<typeof GET_INPUT>;

/** The request written as curl, resolved against an environment; a secret stays as `{{name}}`. */
async function asCurl(
    { found, path }: NodePlace,
    { id, fields, environment }: GetInput,
): Promise<{ curl: string; leftOut?: string[] }> {
    if (fields !== undefined) {
        throw new Error('"fields" picks fields of the item, and "as" answers none: pass one.');
    }

    if (found.workspace.kind !== 'sync') {
        throw new Error(`"${id}" is of Mandor Realtime: it has no curl.`);
    }

    const ask = { found, path, environment: environment ?? null, vars: [] };
    const printed = await itemCurl(ask);
    const leftOut = leftOutNotes(printed);

    return { curl: printed.curl, ...(leftOut.length === 0 ? {} : { leftOut }) };
}

async function item(context: McpContext, input: GetInput): Promise<CallToolResult> {
    const { id, fields } = input;
    const place = await findNode(context, id);
    const { found, path, id: nodeId } = place;
    const file = itemFile(found.repo.root, found.workspace.id, path);

    if (await isFolder(found.repo.root, found.workspace.id, path)) {
        throw new Error(`"${id}" is a folder: list_items with under "${id}" lists what it holds.`);
    }

    if (!(await fileExists(file))) {
        throw new Error(`No item has the id "${id}". list_items gives the ids there are.`);
    }

    const { value, hash } = await readHashed(file, parseCollectionItem);

    if (input.as !== undefined) {
        return jsonResult({ id: nodeId, hash, ...(await asCurl(place, input)) });
    }

    if (input.environment !== undefined) {
        throw new Error('"environment" goes with "as".');
    }

    const valid = itemFieldNames(effectiveItemKind(value.kind, value.body));
    const held = collectionItemFields(value);

    const models = modelsCalledBy(value);
    const called = models.length === 0 ? {} : { models };
    // Told with the examples: a read of other fields only has no use for them.
    const above =
        (fields?.includes('examples') ?? true) ? await inheritedResponses(place, value) : {};
    const picked = pickedFields(held, fields, valid);

    return jsonResult({ id: nodeId, hash, item: picked, ...called, ...above });
}

/** The tools that read the collections of a workspace: its tree, and one item whole. */
export function registerItemReadTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'list_items',
        {
            title: 'List collections and items',
            description:
                'The tree of collections, folders and items (requests in Request, messages and GraphQL operations in Realtime) by origin and workspace. Each node has the id the other tools take; an item has its kind and method mark, and `direction: "incoming"` when it is a message the server sends. Without "under", past 500 items the folders say how many of theirs were left out (`omitted`, `itemsOmitted` in all).',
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
                'One request, message or GraphQL operation whole, as its file holds it, with its hash: update_request, update_message, update_graphql_operation and delete_items ask for that hash, so read right before you change. A message the server sends holds `direction: "incoming"`. `models` names the models its schemas call: get_model reads one. `inherited` lists the responses a request takes from its collection and folders beside its own, by status, name and where each is written: get_folder of `fromId` reads one. With "as": "curl", a request comes written as a curl command, its variables resolved and every secret left as `{{name}}`.',
            inputSchema: GET_INPUT,
            annotations: TOOL_HINTS.read,
        },
        (input) => item(context, input),
    );
}
