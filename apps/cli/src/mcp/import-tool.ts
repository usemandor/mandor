import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { importReportOf } from '../import/import-command.js';
import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';

const INPUT = toolArguments({
    paths: z
        .array(z.string())
        .min(1)
        .describe(
            'The file, or the folder, of the document on this machine: OpenAPI, Postman, Insomnia, Bruno, HAR or AsyncAPI.',
        ),
    workspace: z.string().describe('The workspace it goes into, by its name or its id.'),
    prune: z
        .boolean()
        .optional()
        .describe('Also remove what an earlier import of it wrote and the document no longer has.'),
    dryRun: z.boolean().optional().describe('Tell what the import would do, and write nothing.'),
});

/** The tool that brings a document into a workspace, the way `mandor import` and the window do. */
export function registerImportTool(server: McpServer, context: McpContext): void {
    server.registerTool(
        'import_document',
        {
            title: 'Import a document',
            description:
                'Brings the collection of an API document into a workspace: new requests are added, ones an earlier import wrote are updated, and what the document did not change comes back unchanged. What a person edited since stays as it is. A workspace file of Mandor is refused: the person imports it in its app. Answers what went in, what stayed out and why.',
            inputSchema: INPUT,
            annotations: TOOL_HINTS.import,
        },
        async ({ paths, workspace, prune, dryRun }) =>
            jsonResult(
                await importReportOf(
                    { ...context.io, signal: context.ended },
                    {
                        paths,
                        workspace,
                        prune: prune === true,
                        dryRun: dryRun === true,
                        json: true,
                        repos: [...context.repos],
                        origin: context.origin,
                        help: false,
                    },
                ),
            ),
    );
}
