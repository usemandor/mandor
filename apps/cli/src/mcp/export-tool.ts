import { stat } from 'node:fs/promises';
import { isAbsolute } from 'node:path';

import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import {
    type Exported,
    type ExportAsk,
    exportFiles,
    type ExportFile,
} from '../export/export-files.js';
import { exportReport } from '../export/export-report.js';
import { PARTS } from '../export/tailor-data.js';
import { targetsOf, writeExport } from '../export/write-export.js';
import { exportTarget } from './export-target.js';
import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { TOOL_HINTS } from './tool-hints.js';
import { jsonResult } from './tool-result.js';

const INPUT = toolArguments({
    workspace: z
        .string()
        .optional()
        .describe('The whole workspace to export, by its name or its id. Or pass "id".'),
    id: z
        .string()
        .optional()
        .describe(
            'The id of a collection, folder or request, as list_items gives it: only that is exported. Instead of "workspace".',
        ),
    tags: z
        .array(z.string())
        .optional()
        .describe('Only the requests and messages that wear one of these tags.'),
    excludeTags: z
        .array(z.string())
        .optional()
        .describe(
            'Leaves out the requests and messages that wear one of these tags, such as those made only to test.',
        ),
    format: z
        .string()
        .describe(
            'openapi for Request, asyncapi for Realtime; also mandor, postman, insomnia or bruno, where the app writes them.',
        ),
    path: z
        .string()
        .describe(
            'Absolute path of the file to write on this machine, as in the project of the API; a folder for a format that writes several files. An openapi or asyncapi is JSON into a .json file and YAML otherwise.',
        ),
    variables: z
        .enum(['keep', 'resolve'])
        .optional()
        .describe(
            'keep (default) leaves each {{name}} as written and declares it in the servers; resolve writes its value. A secret is never written.',
        ),
    environment: z
        .string()
        .optional()
        .describe(
            'The only environment listed as a server, and whose values resolve writes. Absent: all of them, and the default one for resolve.',
        ),
    docs: z
        .array(z.string())
        .optional()
        .describe(
            'The docs that go into the description, by title, in this order. Absent: all of the workspace, and none with "id".',
        ),
    connections: z
        .array(z.string())
        .optional()
        .describe(
            'The only connections that go as servers of an asyncapi, by name or id. Absent: all of the workspace, and none with "id".',
        ),
    title: z
        .string()
        .optional()
        .describe('The title of the document, in place of the workspace name.'),
    version: z.string().optional().describe('The version of an openapi or asyncapi document.'),
    without: z.array(z.enum(PARTS)).optional().describe('Parts left out of the document.'),
    overwrite: z.boolean().optional().describe('Replace the file when one is already at path.'),
});

type Input = z.infer<typeof INPUT>;

const AS_TEXT_HINT =
    'Their JSON holds a {{name}} outside quotes, so it left as text. Pass variables: "resolve" to write it as JSON, or quote the name in the request.';

const IN_EXAMPLES_HINT =
    'These examples show {{name}}, which no reader of the document fills in. Give the field an example in its schema, or pass variables: "resolve".';

const CONNECTIONS_HINT =
    'A collection goes without the connections of its workspace, as in the app, so the document has none of their servers. Pass connections with the ones it needs, or "workspace" instead of "id".';

async function isThere(path: string): Promise<boolean> {
    try {
        await stat(path);

        return true;
    } catch {
        return false;
    }
}

/** A file that is there is somebody's work: it is replaced only when asked. */
async function refuseReplacing(files: readonly ExportFile[], path: string): Promise<void> {
    for (const target of await targetsOf(files, path)) {
        if (await isThere(target.path)) {
            throw new Error(
                `There is a file at ${target.path} already. Pass overwrite: true to replace it, or another path.`,
            );
        }
    }
}

/** What the document holds otherwise than asked, by name; nothing to say of what has none. */
function otherwiseOf({ unwritten, generated, asText, inExamples, connectionsLeft }: Exported) {
    return {
        ...(unwritten.length === 0 ? {} : { leftAsVariables: unwritten }),
        ...(generated.length === 0 ? {} : { madeOnEverySend: generated }),
        ...(asText.length === 0 ? {} : { asText: { names: asText, hint: AS_TEXT_HINT } }),
        ...(inExamples === undefined
            ? {}
            : { variablesInExamples: { ...inExamples, hint: IN_EXAMPLES_HINT } }),
        ...(connectionsLeft === undefined
            ? {}
            : { connectionsLeftOut: { ...connectionsLeft, hint: CONNECTIONS_HINT } }),
    };
}

/** What the options of `mandor export` would say for what a call asks. */
function askOf(input: Input): ExportAsk {
    const { environment } = input;

    return {
        format: input.format,
        tags: input.tags ?? [],
        excludeTags: input.excludeTags ?? [],
        title: input.title ?? null,
        docVersion: input.version ?? null,
        envs: environment === undefined ? [] : [environment],
        docs: input.docs ?? [],
        connections: input.connections ?? [],
        without: input.without ?? [],
        variables: input.variables ?? 'keep',
        out: input.path,
        jsonDocument: false,
    };
}

async function exportDocument(context: McpContext, input: Input) {
    const { path, overwrite } = input;

    if (!isAbsolute(path)) {
        throw new Error(`path must be absolute, and "${path}" is not.`);
    }

    const target = await exportTarget(context, input);
    const exported = await exportFiles(target, askOf(input));
    const { files, format } = exported;

    if (overwrite !== true) {
        await refuseReplacing(files, path);
    }

    const written = await targetsOf(files, path);

    context.ended.throwIfAborted();
    await writeExport(context.io, files, format.id, path);

    return {
        written: written.map((file) => file.path),
        bytes: written.reduce((total, { text }) => total + Buffer.byteLength(text), 0),
        ...exportReport(exported.data, format),
        ...otherwiseOf(exported),
    };
}

/** The tool that writes the contract of a workspace, as `mandor export` and the window do. */
export function registerExportTool(server: McpServer, context: McpContext): void {
    server.registerTool(
        'export_document',
        {
            title: 'Export a document',
            description:
                'Writes what a workspace, or one collection, folder or request of it, holds as an API document into a file of this machine: OpenAPI, AsyncAPI and the other formats of its app. Answers where it went, its size, how many operations it carries, and by name what did not fit in the format and why. An openapi or an asyncapi that calls a model the workspace does not have is written all the same, and `missingModels` names each one and what calls it: fix them before handing it over. `missingResponses` names the shared responses the requests call and the workspace does not have: no example of them was written. `variablesInExamples` names the {{name}} its examples still show, and where. `connectionsLeftOut` names the connections a collection went without.',
            inputSchema: INPUT,
            annotations: TOOL_HINTS.export,
        },
        async (input) => jsonResult(await exportDocument(context, input)),
    );
}
