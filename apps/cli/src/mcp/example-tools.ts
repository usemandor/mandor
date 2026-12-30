import type { McpServer } from '@modelcontextprotocol/server';

import { assertOwnOverride, deletedExample, savedExample } from './example-change.js';
import { EXAMPLE_TARGET, SAVE_EXAMPLE_INPUT } from './example-inputs.js';
import { editExamples } from './example-writes.js';
import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { withSchemasLaidOut } from './schema-layout.js';
import { sharedSaved } from './shared-example.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';

/** The tools that write the examples: what a request is expected to answer with. */
export function registerExampleTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'save_example',
        {
            title: 'Save an example',
            description:
                'Adds or changes one example of a request, by its name: the response it answers with (status, body, headers, schema) and what the request sends to get it. Only the fields sent change; the other examples stay. shared has it call a shared response instead.',
            inputSchema: SAVE_EXAMPLE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async ({ id, expectedHash, shared, ...sent }) => {
            if (shared !== undefined) {
                return jsonResult(
                    await sharedSaved(context, { id, expectedHash, shared, ...sent }),
                );
            }

            return jsonResult(
                await editExamples(context, {
                    id,
                    expectedHash,
                    change: (examples, kind) => {
                        assertOwnOverride(sent, kind);

                        return savedExample(examples, withSchemasLaidOut(sent));
                    },
                }),
            );
        },
    );
    server.registerTool(
        'delete_example',
        {
            title: 'Delete an example',
            description:
                'Takes one example out of a request, by its name. A shared response it called stays.',
            inputSchema: toolArguments(EXAMPLE_TARGET),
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
