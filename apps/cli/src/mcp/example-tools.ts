import {
    type CollectionItem,
    effectiveItemKind,
    GRAPHQL_REQUEST_ITEM_KIND,
    parseSendableItem,
    REQUEST_ITEM_KIND,
    type RequestExample,
    sendableItemBody,
} from '@mandor/schema';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { deletedExample, type ExampleChange, savedExample } from './example-change.js';
import { EXAMPLE_TARGET, type ExampleSent, SAVE_EXAMPLE_INPUT } from './example-inputs.js';
import { updateItem, type WrittenItem } from './item-writes.js';
import type { McpContext } from './mcp-context.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';

/** The override an example of each kind does not have, and what it has instead. */
const FOREIGN_OVERRIDE = new Map([
    [REQUEST_ITEM_KIND, { foreign: 'graphql', own: 'body' }],
    [GRAPHQL_REQUEST_ITEM_KIND, { foreign: 'body', own: 'graphql' }],
]);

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

        if (!FOREIGN_OVERRIDE.has(kind)) {
            throw new Error(`"${id}" keeps no examples: only a request does.`);
        }

        const read = parseSendableItem(item);
        const left = change(read.examples, kind);

        name = left.name;

        return {
            ...item,
            kind,
            body: {
                ...sendableItemBody({ ...read, examples: left.examples }),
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

/** Refuses what an example changes of a request that does not have it. */
function assertOwnOverride(sent: ExampleSent, kind: string): void {
    const rule = FOREIGN_OVERRIDE.get(kind);

    if (rule !== undefined && Object.hasOwn(sent.request ?? {}, rule.foreign)) {
        throw new Error(
            `An example of a ${kind} request has no ${rule.foreign}: it changes ${rule.own}.`,
        );
    }
}

/** The tools that write the examples of a request: what it is expected to answer with. */
export function registerExampleTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'save_example',
        {
            title: 'Save an example',
            description:
                'Adds or changes one example of a request, by its name: the response it answers with (status, body, headers, schema) and what the request sends to get it. Only the fields sent change; the other examples stay.',
            inputSchema: SAVE_EXAMPLE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async ({ id, expectedHash, ...sent }) =>
            jsonResult(
                await editExamples(context, {
                    id,
                    expectedHash,
                    change: (examples, kind) => {
                        assertOwnOverride(sent, kind);

                        return savedExample(examples, sent);
                    },
                }),
            ),
    );
    server.registerTool(
        'delete_example',
        {
            title: 'Delete an example',
            description: 'Takes one example out of a request, by its name.',
            inputSchema: z.strictObject(EXAMPLE_TARGET),
            annotations: TOOL_HINTS.remove,
        },
        async ({ id, expectedHash, name }) =>
            jsonResult(
                await editExamples(context, {
                    id,
                    expectedHash,
                    change: (examples) => deletedExample(examples, name),
                }),
            ),
    );
}
