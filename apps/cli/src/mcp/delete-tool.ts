import type { RepoChange } from '@mandor/git';
import {
    ChangedOnDiskError,
    connectionFile,
    deleteConnection,
    isFolder,
    itemFile,
    nameInText,
    nodePlaces,
    removeCollectionNode,
    repoRelative,
    unchangedText,
} from '@mandor/store-fs';
import type { CallToolResult, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { toolArguments } from './input-schema.js';
import { type McpContext, servedWorkspaces } from './mcp-context.js';
import { connectionIdPlace, writtenNodePlace } from './node-place.js';
import { jsonResult } from './tool-result.js';
import { type Committed, committedWrite, inRepoTurns } from './written-in-repo.js';
import { TOOL_HINTS } from './tool-hints.js';

const READ_ENTRIES = z
    .array(
        z.strictObject({
            id: z.string(),
            expectedHash: z.string().describe('The hash it had when you read it.'),
        }),
    )
    .optional();

const INPUT = toolArguments({
    items: READ_ENTRIES.describe('Requests or messages, by the id list_items gives.'),
    connections: READ_ENTRIES.describe(
        'Connections of Realtime, by the id list_connections gives.',
    ),
});

type Entry = { id: string; expectedHash: string };

/** One thing to delete, found: its file, the paths its commit takes, and how its commit reads. */
type Doomed = {
    id: string;
    expectedHash: string;
    found: FoundWorkspace;
    file: string;
    paths: string[];
    change: (name: string) => RepoChange;
    remove: () => Promise<void>;
};

async function itemDoomed(found: readonly FoundWorkspace[], entry: Entry): Promise<Doomed> {
    const place = await writtenNodePlace(found, entry.id);
    const { repo, workspace } = place.found;

    if (await isFolder(repo.root, workspace.id, place.path)) {
        throw new Error(`"${entry.id}" is a folder: delete_folder takes it once it is empty.`);
    }

    return {
        ...entry,
        id: place.id,
        found: place.found,
        file: itemFile(repo.root, workspace.id, place.path),
        paths: nodePlaces(repo.root, workspace.id, place.path),
        change: (name) => ({ kind: 'delete-item', name }),
        remove: () => removeCollectionNode(repo.root, workspace.id, place.path),
    };
}

function connectionDoomed(found: readonly FoundWorkspace[], entry: Entry): Doomed {
    const place = connectionIdPlace(found, entry.id);
    const { repo, workspace } = place.found;
    const file = connectionFile(repo.root, workspace.id, place.path);

    return {
        ...entry,
        found: place.found,
        file,
        paths: [repoRelative(repo.root, file)],
        change: (name) => ({ kind: 'delete-connection', name }),
        remove: () => deleteConnection(repo.root, workspace.id, place.path),
    };
}

/** One to delete with the text it still has, the very text the agent read. */
type Checked = { doomed: Doomed; text: string };

/** One deleted: its id, the name it had and whether its commit landed. */
type Deleted = { id: string; name: string } & Committed;

/** The text it still has when it says what was read; none when it changed since or is gone. */
async function textAsRead(doomed: Doomed): Promise<string | undefined> {
    return unchangedText(doomed.file, doomed.expectedHash).catch((error: unknown) => {
        if (error instanceof ChangedOnDiskError) {
            return undefined;
        }

        throw error;
    });
}

/** Refuses an id handed twice: deleted once, it would be refused as gone with half the call done. */
function assertOnce(entries: readonly Entry[]): void {
    const ids = entries.map(({ id }) => id);
    const twice = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];

    if (twice.length > 0) {
        throw new Error(`${twice.join(', ')} is handed twice. Hand each one once.`);
    }
}

/** Deletes one already checked, in a commit of its own as the app does. */
async function deleted({ doomed, text }: Checked): Promise<Deleted> {
    const { repo } = doomed.found;

    return committedWrite({
        repo,
        paths: doomed.paths,
        change: ({ name }) => doomed.change(name),
        work: async () => {
            await doomed.remove();

            return { id: doomed.id, name: nameInText(repoRelative(repo.root, doomed.file), text) };
        },
    });
}

/** A deletion that failed half way: what went is told, because it cannot come back. */
function cutShort(done: readonly { id: string }[], id: string, error: unknown): Error {
    const reason = error instanceof Error ? error.message : String(error);
    const before = done.map((each) => each.id).join(', ');

    return new Error(
        `Deleting "${id}" failed: ${reason}. Deleted before it: ${before === '' ? 'nothing' : before}. It and the ones after it are kept.`,
        { cause: error },
    );
}

/**
 * Checks every one against the hash it was read with and then deletes them, all in the turns of
 * their repos: no write of this server lands between the check and the deletion.
 */
async function deletedAll(doomed: readonly Doomed[]): Promise<CallToolResult> {
    const read = await Promise.all(
        doomed.map(async (each) => ({ doomed: each, text: await textAsRead(each) })),
    );
    const checked = read.filter((each): each is Checked => each.text !== undefined);
    const stale = read.filter(({ text }) => text === undefined).map((each) => each.doomed.id);
    const results: Deleted[] = [];

    if (stale.length > 0) {
        throw new Error(
            `Nothing was deleted: ${stale.join(', ')} changed since you read it, or is gone. Read again, and decide with what is there now.`,
        );
    }

    for (const each of checked) {
        results.push(
            await deleted(each).catch((error: unknown) => {
                throw cutShort(results, each.doomed.id, error);
            }),
        );
    }

    return jsonResult({ deleted: results });
}

/**
 * Deletes every one or none. Each is checked against the hash it was read with before anything
 * goes: an agent that cleans up what it made must not take what a person changed since.
 */
async function deleteAll(
    context: McpContext,
    { items = [], connections = [] }: z.infer<typeof INPUT>,
): Promise<CallToolResult> {
    const found = await servedWorkspaces(context);
    const doomed = [
        ...(await Promise.all(items.map((entry) => itemDoomed(found, entry)))),
        ...connections.map((entry) => connectionDoomed(found, entry)),
    ];
    const roots = doomed.map((each) => each.found.repo.root);

    assertOnce(doomed);

    return inRepoTurns(context.ended, roots, () => deletedAll(doomed));
}

/** The tool that takes away items and connections an agent read. */
export function registerDeleteTool(server: McpServer, context: McpContext): void {
    server.registerTool(
        'delete_items',
        {
            title: 'Delete items and connections',
            description:
                'Deletes requests, messages and connections, each with the hash it had when you read it. If any changed since, nothing is deleted. Each deletion is one change in the history of the origin, which keeps it.',
            inputSchema: INPUT,
            annotations: TOOL_HINTS.remove,
        },
        (input) => deleteAll(context, input),
    );
}
