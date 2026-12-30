import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { importReportOf } from '../import/import-command.js';
import type { ImportOptions } from '../import/import-options.js';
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
    workspace: z.string().optional().describe('The workspace it goes into, by its name or its id.'),
    newWorkspace: z
        .string()
        .optional()
        .describe(
            'Instead of "workspace": makes a new one for the whole document, under this name, or under the one of the document when empty.',
        ),
    origin: z
        .string()
        .optional()
        .describe('The origin to look in or make it in, by the name the app shows.'),
    convertScripts: z
        .boolean()
        .optional()
        .describe(
            'Convert the scripts of another app to the Mandor API. The answer names what could not be.',
        ),
    prune: z
        .boolean()
        .optional()
        .describe('Also remove what an earlier import of it wrote and the document no longer has.'),
    dryRun: z.boolean().optional().describe('Tell what the import would do, and write nothing.'),
});

type Asked = z.infer<typeof INPUT>;

/** The origin the call is about: the one named, inside the one the server was started for. */
function originAsked(context: McpContext, written: string | undefined): string | null {
    if (written !== undefined && context.origin !== null && written !== context.origin) {
        throw new Error(`The server serves only the origin "${context.origin}".`);
    }

    return written ?? context.origin;
}

/** What the tool was asked, as `mandor import` is asked it. */
function optionsOf(context: McpContext, asked: Asked): ImportOptions {
    const { workspace, newWorkspace } = asked;

    if ((workspace === undefined) === (newWorkspace === undefined)) {
        throw new Error(
            'Pass "workspace" or "newWorkspace", one of the two: a workspace that is there, or one to make for the document.',
        );
    }

    return {
        paths: asked.paths,
        workspace: workspace ?? null,
        newWorkspace: newWorkspace ?? null,
        convertScripts: asked.convertScripts === true,
        prune: asked.prune === true,
        dryRun: asked.dryRun === true,
        json: true,
        repos: [...context.repos],
        origin: originAsked(context, asked.origin),
        help: false,
    };
}

/** The tool that brings a document into a workspace, the way `mandor import` and the window do. */
export function registerImportTool(server: McpServer, context: McpContext): void {
    server.registerTool(
        'import_document',
        {
            title: 'Import a document',
            description:
                'Brings the collection of an API document into a workspace: new requests are added, ones an earlier import wrote are updated, and each part of one a person edited since stays as they have it while the rest follows the document. With "newWorkspace" the whole contract comes into one of its own, its environments and auth too; a workspace file of Mandor goes only that way. Answers what went in, what stayed out and why.',
            inputSchema: INPUT,
            annotations: TOOL_HINTS.import,
        },
        async (asked) =>
            jsonResult(
                await importReportOf(
                    { ...context.io, signal: context.ended },
                    optionsOf(context, asked),
                ),
            ),
    );
}
