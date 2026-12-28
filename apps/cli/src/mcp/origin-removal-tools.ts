import { rm } from 'node:fs/promises';

import { unsyncedChanges } from '@mandor/git';
import { LOCAL_ORIGIN_ID } from '@mandor/schema';
import {
    emptyRepo,
    forgetActiveOrigin,
    forgetOrigin,
    globalsFile,
    listConflicts,
    readActiveOrigin,
    repoFile,
    repoRelative,
    type StoredOrigin,
} from '@mandor/store-fs';
import type { CallToolResult, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { foundOrigin } from '../repos/found-origin.js';
import { userDataOf } from '../repos/known-repos.js';
import { pendingFiles } from '../repos/pending-files.js';
import { savePending } from '../repos/save-pending.js';
import { APP } from './app-input.js';
import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { TOOL_HINTS } from './tool-hints.js';
import { jsonResult } from './tool-result.js';
import { committedWrite, inRepoTurns } from './written-in-repo.js';

const INPUT = {
    app: APP,
    origin: z.string().describe('The name of the origin, as list_origins gives it.'),
};

const EMPTY_INPUT = toolArguments({
    ...INPUT,
    confirm: z
        .string()
        .describe('The exact name of the origin again, once the person asked to empty it.'),
});

const REMOVE_INPUT = toolArguments(INPUT);

/** Where the work of a repo is, as git spells it. */
function placesOf(root: string): string[] {
    return [
        repoRelative(root, repoFile(root)),
        repoRelative(root, globalsFile(root)),
        'workspaces',
    ];
}

async function empty(
    context: McpContext,
    { app, origin, confirm }: z.infer<typeof EMPTY_INPUT>,
): Promise<CallToolResult> {
    const { name, id, root } = await foundOrigin(context, app, origin);
    const repo = { origin: name, id, root, commits: true };
    const paths = placesOf(root);

    if (confirm !== name) {
        throw new Error('Nothing was emptied: confirm takes the exact name of the origin.');
    }

    return inRepoTurns(context.ended, [root], async () => {
        await savePending(repo, paths);

        const done = await committedWrite({
            repo,
            paths,
            change: () => ({ kind: 'empty-repo' }),
            work: async () => {
                await emptyRepo(root);

                return { emptied: name };
            },
        });

        return jsonResult(done);
    });
}

/** What of an origin exists only on this machine, said so the person can act on it. */
async function onlyHere({ root }: StoredOrigin): Promise<string | null> {
    const [unsynced, pending, { conflicts }] = await Promise.all([
        unsyncedChanges(root),
        pendingFiles(root, placesOf(root)),
        listConflicts(root),
    ]);
    const changes = (unsynced?.size ?? 0) + pending.size;

    if (changes > 0) {
        return `it has ${String(changes)} change(s) not synced yet, which would be lost. The person syncs it in the app first.`;
    }

    if (conflicts.length > 0) {
        return 'it has conflicts waiting for an answer. The person solves them in the app first.';
    }

    return null;
}

/** The app keeps working in the folder of the origin it has open: taking it away is its call. */
async function refusalOf(userData: string, stored: StoredOrigin): Promise<string | null> {
    if (stored.id === LOCAL_ORIGIN_ID) {
        return 'the local origin cannot be removed.';
    }

    if ((await readActiveOrigin(userData).catch(() => null)) === stored.id) {
        return 'it is the one open in the app. The person opens another first.';
    }

    return onlyHere(stored);
}

async function remove(
    context: McpContext,
    { app, origin }: z.infer<typeof REMOVE_INPUT>,
): Promise<CallToolResult> {
    const stored = await foundOrigin(context, app, origin);
    const userData = userDataOf(context.io.appData, app);

    return inRepoTurns(context.ended, [stored.root], async () => {
        const refusal = await refusalOf(userData, stored);

        if (refusal !== null) {
            throw new Error(`"${origin}" was not removed: ${refusal}`);
        }

        // Windows holds the handles of git a moment after it ends.
        await rm(stored.root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
        await forgetOrigin(userData, stored.id);
        await forgetActiveOrigin(userData, stored.id);

        return jsonResult({ removed: origin });
    });
}

/** The tools that take work out of an origin, or an origin out of its app. */
export function registerOriginRemovalTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'empty_origin',
        {
            title: 'Empty an origin',
            description:
                'Takes every workspace and the global variables out of an origin, for everyone who syncs it. It is one change in its history, so restore_change brings them back. Only when the person asked for it.',
            inputSchema: EMPTY_INPUT,
            annotations: TOOL_HINTS.remove,
        },
        (input) => empty(context, input),
    );
    server.registerTool(
        'remove_origin',
        {
            title: 'Remove an origin',
            description:
                'Takes an origin off the list of an app, with its copy on this machine; what was synced stays at its url. Refused for the local one, for the one open in the app and while something in it is not synced.',
            inputSchema: REMOVE_INPUT,
            annotations: TOOL_HINTS.remove,
        },
        (input) => remove(context, input),
    );
}
