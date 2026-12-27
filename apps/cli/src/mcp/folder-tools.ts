import { readdir } from 'node:fs/promises';
import { basename } from 'node:path';

import {
    folderDir,
    nodePlaces,
    orderFile,
    readFolderSettings,
    removeCollectionNode,
} from '@mandor/store-fs';
import type { CallToolResult, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { createdCollection, createdFolder } from './folder-creation.js';
import { FOLDER_SETTINGS } from './folder-inputs.js';
import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { assertGroup, findNode, type NodePlace } from './node-place.js';
import { jsonResult } from './tool-result.js';
import { writtenInRepo } from './written-in-repo.js';
import { TOOL_HINTS } from './tool-hints.js';

const NAME = z.string().describe('The name a person reads in the app.');

const ID = z.string().describe('The id list_items gives.');

/** What the system leaves in a folder somebody opened: nothing anyone put there to keep. */
const SYSTEM_FILES: ReadonlySet<string> = new Set(['.DS_Store', 'Thumbs.db']);

/**
 * How many entries the directory of a group holds besides its own file, which keeps its name and
 * the order of what hangs from it. Disk is asked, not the tree: the tree leaves out a file it
 * cannot read, and taking the directory away would take that file with it.
 */
async function heldBy(place: NodePlace): Promise<number> {
    const { repo, workspace } = place.found;
    const own = basename(orderFile(repo.root, workspace.id, place.path));
    const names = await readdir(folderDir(repo.root, workspace.id, place.path));

    return names.filter((name) => name !== own && !SYSTEM_FILES.has(name)).length;
}

function things(count: number): string {
    return count === 1 ? '1 thing' : `${String(count)} things`;
}

/**
 * Deletes a collection or folder that holds nothing. One that still holds anything is refused:
 * what goes is told item by item, each with the hash that shows it was read. Both checks run in
 * the turn of the repo, after every write that came before.
 */
async function emptyFolder(context: McpContext, id: string): Promise<CallToolResult> {
    const place = await findNode(context, id);
    const { repo, workspace } = place.found;

    return jsonResult(
        await writtenInRepo({
            repo,
            ended: context.ended,
            paths: nodePlaces(repo.root, workspace.id, place.path),
            change: ({ name }) => ({ kind: 'delete-folder', name }),
            work: async () => {
                await assertGroup(place);

                const held = await heldBy(place);
                const { name } = await readFolderSettings(repo.root, workspace.id, place.path);

                if (held > 0) {
                    throw new Error(
                        `"${id}" holds ${things(held)}. Delete them first: delete_items for items, delete_folder for empty folders.`,
                    );
                }

                await removeCollectionNode(repo.root, workspace.id, place.path);

                return { deleted: id, name };
            },
        }),
    );
}

/** The tools that make and take away the groups items live in. */
export function registerFolderTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'create_collection',
        {
            title: 'Create a collection',
            description:
                'A collection at the top of a workspace, where folders and items go, with its settings if it starts with any. Answers its id and hash.',
            inputSchema: toolArguments({
                workspace: z.string().describe('The workspace, by its name or its id.'),
                name: NAME,
                ...FOLDER_SETTINGS,
            }),
            annotations: TOOL_HINTS.write,
        },
        ({ workspace, ...group }) => createdCollection(context, workspace, group),
    );
    server.registerTool(
        'create_folder',
        {
            title: 'Create a folder',
            description:
                'A folder inside a collection or another folder, with its settings if it starts with any. Answers its id and hash.',
            inputSchema: toolArguments({ parent: ID, name: NAME, ...FOLDER_SETTINGS }),
            annotations: TOOL_HINTS.write,
        },
        ({ parent, ...group }) => createdFolder(context, parent, group),
    );
    server.registerTool(
        'delete_folder',
        {
            title: 'Delete an empty folder',
            description:
                'Deletes a collection or folder that holds nothing. One that still holds items is refused: delete them with delete_items first.',
            inputSchema: toolArguments({ id: ID }),
            annotations: TOOL_HINTS.remove,
        },
        ({ id }) => emptyFolder(context, id),
    );
}
