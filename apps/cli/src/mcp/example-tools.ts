import {
    type CollectionItem,
    effectiveItemKind,
    parseSendableItem,
    type RequestExample,
    sendableItemBody,
} from '@mandor/schema';
import { isFolder } from '@mandor/store-fs';
import type { McpServer } from '@modelcontextprotocol/server';

import { withoutAgentFiles } from './agent-files.js';
import {
    assertOwnOverride,
    deletedExample,
    type ExampleChange,
    keepsExamples,
    savedExample,
} from './example-change.js';
import { editFolderResponses } from './folder-responses.js';
import { EXAMPLE_TARGET, SAVE_EXAMPLE_INPUT } from './example-inputs.js';
import { toolArguments } from './input-schema.js';
import { updateItem, type WrittenItem } from './item-writes.js';
import type { McpContext } from './mcp-context.js';
import { findNode } from './node-place.js';
import { withSchemasLaidOut } from './schema-layout.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';

type Target = { id: string; expectedHash: string };

type Edit = Target & {
    change: (examples: readonly RequestExample[], kind: string) => ExampleChange;
};

/**
 * Writes the examples of a request of either kind, and answers the name of the one written. The
 * request is written as the app writes it, so one an old file kept in an old form leaves it.
 */
export async function editExamples(
    context: McpContext,
    { id, expectedHash, change }: Edit,
): Promise<WrittenItem & { name: string }> {
    let name = '';

    function changed(item: CollectionItem): CollectionItem {
        const kind = effectiveItemKind(item.kind, item.body);

        if (!keepsExamples(kind)) {
            throw new Error(`"${id}" keeps no examples: only a request does.`);
        }

        const read = parseSendableItem(item);
        const left = change(read.examples, kind);

        name = left.name;

        const written = sendableItemBody({ ...read, examples: left.examples });

        return {
            ...item,
            kind,
            body: {
                ...withoutAgentFiles(written, item.body),
                // An old file kept a schema per status here; its examples were read carrying them.
                ...(Object.hasOwn(item.body, 'responseSchemas') && { responseSchemas: undefined }),
            },
        };
    }

    const written = await updateItem(context, {
        app: 'request',
        id,
        expectedHash,
        change: changed,
    });

    return { ...written, name };
}

/** Writes the examples of whatever the id names: a request, or a collection or folder. */
async function editedAt(context: McpContext, edit: Edit): Promise<WrittenItem & { name: string }> {
    const place = await findNode(context, edit.id);
    const { repo, workspace } = place.found;

    if (await isFolder(repo.root, workspace.id, place.path)) {
        return editFolderResponses(context, place, edit);
    }

    return editExamples(context, edit);
}

/**
 * The tools that write the examples: what a request is expected to answer with, and the responses a
 * collection or folder hands down to every request below it.
 */
export function registerExampleTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'save_example',
        {
            title: 'Save an example',
            description:
                'Adds or changes one example of a request, by its name: the response it answers with (status, body, headers, schema) and what the request sends to get it. On a collection or folder it writes a response every request below may get, such as a 401, so it is written once; it has no request. Only the fields sent change; the other examples stay.',
            inputSchema: SAVE_EXAMPLE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async ({ id, expectedHash, ...sent }) =>
            jsonResult(
                await editedAt(context, {
                    id,
                    expectedHash,
                    change: (examples, kind) => {
                        assertOwnOverride(sent, kind);

                        return savedExample(examples, withSchemasLaidOut(sent));
                    },
                }),
            ),
    );
    server.registerTool(
        'delete_example',
        {
            title: 'Delete an example',
            description:
                'Takes one example out of a request, or one response out of a collection or folder, by its name.',
            inputSchema: toolArguments(EXAMPLE_TARGET),
            annotations: TOOL_HINTS.remove,
        },
        async ({ id, expectedHash, name }) =>
            jsonResult(
                await editedAt(context, {
                    id,
                    expectedHash,
                    change: (examples) => deletedExample(examples, name),
                }),
            ),
    );
}
