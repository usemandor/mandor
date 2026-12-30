import { listOrigins, loadRepo } from '@mandor/store-fs';
import type { CallToolResult, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { addOrigin } from '../repos/add-origin.js';
import { type AppName, KIND_OF_APP } from '../repos/app-names.js';
import { SERVES_FOLDERS } from '../repos/found-origin.js';
import { userDataOf } from '../repos/known-repos.js';
import { NoOriginError } from '../repos/no-origin-error.js';
import { APP } from './app-input.js';
import { toolArguments } from './input-schema.js';
import { type McpContext, NO_ORIGIN_YET, servedRepos } from './mcp-context.js';
import { folderName } from './served-workspace.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';

const APPS: readonly AppName[] = ['request', 'realtime'];

const LIST_INPUT = toolArguments({ app: APP.optional() });

const ADD_INPUT = toolArguments({
    app: APP,
    name: z.string().trim().min(1).describe('What the app calls it, unlike any other of its own.'),
    url: z
        .string()
        .trim()
        .min(1)
        .describe(
            'The git repository, as the person gave it: https://, ssh://, user@host:path, file:// or the absolute path of a bare repository folder. Empty, or one Mandor wrote. No password or token inside.',
        ),
});

/** One told to serve a single origin would add one it then does not serve. */
const SERVES_ONE =
    'This server serves a single origin, so an origin added here would not be served. The person adds it in the Mandor app.';

/** The folders the server was started with, each as the origin it stands for. */
async function folderOrigins(context: McpContext, asked: AppName | undefined): Promise<object[]> {
    const repos = await servedRepos(context);
    const listed = await Promise.all(
        repos.map(async (repo) => {
            const kinds = new Set((await loadRepo(repo.root)).workspaces.map(({ kind }) => kind));
            const apps = APPS.filter((app) => kinds.has(KIND_OF_APP[app]));
            const [app] = apps;
            const row = { name: await folderName(repo), kind: 'folder', folder: repo.origin };

            if (asked !== undefined && apps.length > 0 && !apps.includes(asked)) {
                return [];
            }

            return [app === undefined ? row : { app, ...row }];
        }),
    );

    return listed.flat();
}

async function origins(context: McpContext, asked: AppName | undefined): Promise<CallToolResult> {
    if (context.repos.length > 0) {
        return jsonResult({ origins: await folderOrigins(context, asked) });
    }

    const apps = asked === undefined ? APPS : [asked];
    const listed = await Promise.all(
        apps.map(async (app) => {
            const stored = await listOrigins(userDataOf(context.io.appData, app));

            return stored.map(({ name, kind, url, root }) => ({
                app,
                name,
                kind,
                url,
                folder: root,
            }));
        }),
    );
    const served = listed
        .flat()
        .filter(({ name }) => context.origin === null || name === context.origin);

    if (served.length === 0) {
        throw new Error(NO_ORIGIN_YET);
    }

    return jsonResult({ origins: served });
}

async function add(
    context: McpContext,
    input: z.infer<typeof ADD_INPUT>,
    called: AbortSignal,
): Promise<CallToolResult> {
    assertAdds(context);

    const signal = AbortSignal.any([context.ended, called]);
    const ask = { appData: context.io.appData, ...input, signal };
    const { name, kind, url } = await addOrigin(ask).catch((error: unknown) => {
        if (error instanceof NoOriginError) {
            throw new Error(NO_ORIGIN_YET, { cause: error });
        }

        throw error;
    });

    return jsonResult({ app: input.app, name, kind, url });
}

function assertAdds(context: McpContext): void {
    context.ended.throwIfAborted();

    if (context.repos.length > 0) {
        throw new Error(SERVES_FOLDERS);
    }

    if (context.origin !== null) {
        throw new Error(SERVES_ONE);
    }
}

/** The tools of the origins: where the workspaces of each app live, and one more of them. */
export function registerOriginTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'list_origins',
        {
            title: 'List origins',
            description:
                'The origins of Mandor on this machine, the places its workspaces live: app, name, kind, url and `folder`, where its files are. Local is the one with no url. A server kept to some folders lists those folders instead.',
            inputSchema: LIST_INPUT,
            annotations: TOOL_HINTS.read,
        },
        ({ app }) => origins(context, app),
    );
    server.registerTool(
        'add_origin',
        {
            title: 'Add an origin',
            description:
                'Adds an origin to an app from a git repository and brings its workspaces down now, with the git sign-in the person already has. An empty repository is started as a Mandor one. Its workspaces then show in list_workspaces.',
            inputSchema: ADD_INPUT,
            annotations: TOOL_HINTS.connect,
        },
        (input, ctx) => add(context, input, ctx.mcpReq.signal),
    );
}
