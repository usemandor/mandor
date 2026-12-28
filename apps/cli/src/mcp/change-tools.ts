import {
    fileTexts,
    listChanges,
    readChange,
    undoChange,
    undoScope,
    unitFiles,
    type ChangeSummary,
    type UndoResult,
} from '@mandor/git';
import type { CallToolResult, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { foundOrigin } from '../repos/found-origin.js';
import { savePending } from '../repos/save-pending.js';
import { APP } from './app-input.js';
import { changeTitleText } from './change-title-text.js';
import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { TOOL_HINTS } from './tool-hints.js';
import { jsonResult } from './tool-result.js';
import { committedWrite, inRepoTurns } from './written-in-repo.js';

const ID = z
    .string()
    .regex(/^[0-9a-f]{7,40}$/u)
    .describe('The id of a change, as list_changes gives it.');

const ORIGIN = {
    app: APP,
    origin: z.string().describe('The name of the origin, as list_origins gives it.'),
};

const LIST_INPUT = toolArguments({
    ...ORIGIN,
    show: z
        .enum(['all', 'deleted', 'mine'])
        .optional()
        .describe(
            'all (default), only those that deleted something, or only those of this person.',
        ),
    query: z.string().max(200).optional().describe('Words the title or the names have to hold.'),
    from: z
        .strictObject({ head: ID, skip: z.number().int().min(0) })
        .optional()
        .describe('The next of the page before, to read the one after it.'),
    limit: z
        .number()
        .int()
        .min(1)
        .max(100)
        .optional()
        .describe('Changes per page; 20 when left out.'),
});

const FILE = z
    .number()
    .int()
    .min(0)
    .optional()
    .describe('One file of the change, by its index in get_change.');

const GET_INPUT = toolArguments({ ...ORIGIN, change: ID, file: FILE });

const RESTORE_INPUT = toolArguments({
    ...ORIGIN,
    change: ID,
    file: FILE,
    rename: z
        .boolean()
        .optional()
        .describe('Brings back under a free name what would share one with something of today.'),
});

function row({ title, ...summary }: ChangeSummary): object {
    return { ...summary, title: changeTitleText(title) };
}

type RestoreAnswer = {
    status: UndoResult['status'];
    left?: string[];
};

/** The answer of a restore, without where its files went. */
function answerOf(result: UndoResult): RestoreAnswer {
    if ('blocks' in result) {
        return result;
    }

    const left = 'left' in result ? result.left : [];

    return { status: result.status, ...(left.length > 0 ? { left } : {}) };
}

async function list(
    context: McpContext,
    { app, origin, show, query, from, limit }: z.infer<typeof LIST_INPUT>,
): Promise<CallToolResult> {
    const { root } = await foundOrigin(context, app, origin);
    const page = await listChanges(root, {
        show: show ?? 'all',
        query: query ?? '',
        from,
        limit: limit ?? 20,
    });

    return jsonResult({ ...page, changes: page.changes.map(row) });
}

async function get(
    context: McpContext,
    { app, origin, change, file }: z.infer<typeof GET_INPUT>,
): Promise<CallToolResult> {
    const { root } = await foundOrigin(context, app, origin);
    const found = await readChange(root, change);

    if (found === null) {
        throw new Error(`The origin has no change "${change}": list_changes gives them.`);
    }

    const { files, ...summary } = found;
    const listed = files.map((each, index) => ({
        file: index,
        kind: each.kind,
        mark: each.mark,
        name: each.name,
        workspace: each.workspace,
        collection: each.collection,
        added: each.added,
        removed: each.removed,
    }));

    if (file === undefined) {
        return jsonResult({ ...row(summary), files: listed });
    }

    const texts = await fileTexts(root, change, file);

    if (texts === null) {
        throw new Error(`The change has no file ${String(file)}.`);
    }

    return jsonResult({ ...listed[file], ...texts });
}

async function restore(
    context: McpContext,
    { app, origin, change, file, rename }: z.infer<typeof RESTORE_INPUT>,
): Promise<CallToolResult> {
    const { name, id, root } = await foundOrigin(context, app, origin);
    const repo = { origin: name, id, root, commits: true };

    return inRepoTurns(context.ended, [root], async () => {
        const files = file === undefined ? undefined : await unitFiles(root, change, file);
        const paths = files?.map((each) => each.path);
        const scope = await undoScope(root, change, paths);

        if (scope === null || paths?.length === 0) {
            throw new Error('Nothing was restored: the origin has no such change or file.');
        }

        await savePending(repo, scope.places);

        const done = await committedWrite({
            repo,
            paths: scope.places,
            change: () => ({ kind: 'undo-change', undoes: scope.kind, id: change }),
            work: async () => answerOf(await undoChange(root, change, { paths, rename })),
        });

        return jsonResult(done);
    });
}

/** The tools of the history of an origin: what changed, and taking a change back. */
export function registerChangeTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'list_changes',
        {
            title: 'List changes',
            description:
                'The history of an origin, newest first: id, title, author, time and whether it is still to be synced.',
            inputSchema: LIST_INPUT,
            annotations: TOOL_HINTS.read,
        },
        (input) => list(context, input),
    );
    server.registerTool(
        'get_change',
        {
            title: 'Get one change',
            description:
                'What one change did: its files with their marks and line counts. With file, the text of that one before and after. Secret values are never in it.',
            inputSchema: GET_INPUT,
            annotations: TOOL_HINTS.read,
        },
        (input) => get(context, input),
    );
    server.registerTool(
        'restore_change',
        {
            title: 'Restore a change',
            description:
                'Takes one change back, all of it or one file: brings back what it deleted or turns back what it edited, as a new change on top. Nothing of today is written over: when something is in the way, status is blocked and blocks says why. A copy of an environment whose secret values cannot be taken out of it stays out, and left names it.',
            inputSchema: RESTORE_INPUT,
            annotations: TOOL_HINTS.remove,
        },
        (input) => restore(context, input),
    );
}
