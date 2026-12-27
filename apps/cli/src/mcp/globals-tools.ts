import {
    contentHashOf,
    globalsFile,
    readGlobals,
    readTextOrNull,
    repoRelative,
    writeGlobals,
} from '@mandor/store-fs';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { assertStillRead } from './as-read.js';
import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';
import { assertNoTypedSecret, changedVariables, VARIABLE_SENT } from './variable-change.js';
import { listedVariable } from './workspace-read-tools.js';
import { originRepo } from './served-workspace.js';
import { ORIGIN_OF_APP } from './workspace-inputs.js';
import { writtenInRepo } from './written-in-repo.js';

const READ_INPUT = toolArguments(ORIGIN_OF_APP);

const UPDATE_INPUT = toolArguments({
    ...ORIGIN_OF_APP,
    expectedHash: z.string().describe('The hash get_globals or the last write answered.'),
    set: z
        .array(VARIABLE_SENT)
        .optional()
        .describe('Variables to add or change, by name; the others stay.'),
    remove: z.array(z.string()).optional().describe('Names of variables to take away.'),
});

/** The hash of the globals file, which an origin that never saved one does not have yet. */
async function globalsHash(root: string): Promise<string> {
    return contentHashOf((await readTextOrNull(globalsFile(root))) ?? '');
}

async function read(context: McpContext, input: z.infer<typeof READ_INPUT>): Promise<object> {
    const { root } = await originRepo(context, input.origin, input.app);
    const { variables } = await readGlobals(root);

    return { hash: await globalsHash(root), variables: variables.map(listedVariable) };
}

async function updated(context: McpContext, input: z.infer<typeof UPDATE_INPUT>): Promise<object> {
    const { origin, app, expectedHash, set = [], remove = [] } = input;
    const repo = await originRepo(context, origin, app);
    const file = globalsFile(repo.root);

    return writtenInRepo({
        repo,
        ended: context.ended,
        paths: [repoRelative(repo.root, file)],
        change: () => ({ kind: 'update-globals' }),
        work: async () => {
            const { variables } = await readGlobals(repo.root);

            assertStillRead('the globals', {
                now: await globalsHash(repo.root),
                read: expectedHash,
            });
            assertNoTypedSecret(variables);
            await writeGlobals(repo.root, {
                variables: changedVariables(variables, set, remove),
            });

            return { hash: await globalsHash(repo.root) };
        },
    });
}

/** The tools that read and write the variables every workspace of an origin shares. */
export function registerGlobalsTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'get_globals',
        {
            title: 'Read the globals of an origin',
            description:
                'The variables every workspace of an origin shares, with the hash update_globals asks for. A secret shows its name, never a value.',
            inputSchema: READ_INPUT,
            annotations: TOOL_HINTS.read,
        },
        async (input) => jsonResult(await read(context, input)),
    );
    server.registerTool(
        'update_globals',
        {
            title: 'Update the globals of an origin',
            description:
                'Changes some global variables by name without sending the rest. A key or a password goes as secret: true with no value.',
            inputSchema: UPDATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await updated(context, input)),
    );
}
