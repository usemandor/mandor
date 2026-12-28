import { basename } from 'node:path';

import { childPath, docPlace, newId } from '@mandor/schema';
import {
    createDocFolder,
    deleteDocFolder,
    docFolderDir,
    docLevelFile,
    docPlaces,
    repoRelative,
} from '@mandor/store-fs';
import type { CallToolResult } from '@modelcontextprotocol/server';

import { folderPathOf } from './doc-folder-of.js';
import { docIdOf, findDoc } from './doc-node-id.js';
import type { NewGroup } from './folder-creation.js';
import { heldEntries, things } from './held-entries.js';
import type { McpContext } from './mcp-context.js';
import { jsonResult } from './tool-result.js';
import { writtenInRepo } from './written-in-repo.js';

/** Makes a folder of docs in the top or in another one, as `create_folder` makes one of items. */
export async function createdDocFolder(
    context: McpContext,
    parent: string,
    { name, ...sent }: NewGroup,
): Promise<CallToolResult> {
    const settings = Object.keys(sent);

    if (settings.length > 0) {
        throw new Error(
            `A folder of the docs has a name and no settings: leave out ${settings.join(', ')}.`,
        );
    }

    const place = await findDoc(context, parent);
    const { repo, workspace } = place.found;
    const holder = folderPathOf(place);
    const id = newId();
    const paths = [
        ...docPlaces(repo.root, workspace.id, childPath(holder, id)),
        repoRelative(repo.root, docLevelFile(repo.root, workspace.id, holder)),
    ];

    return jsonResult(
        await writtenInRepo({
            repo,
            ended: context.ended,
            paths,
            change: () => ({ kind: 'create-folder', name }),
            work: async () => {
                const path = await createDocFolder(repo.root, workspace.id, holder, { id, name });

                return { id: docIdOf(workspace.id, path) };
            },
        }),
    );
}

/** Deletes a folder of docs that holds nothing: what goes is told doc by doc, with its hash. */
export async function deletedDocFolder(context: McpContext, id: string): Promise<CallToolResult> {
    const place = await findDoc(context, id);
    const { repo, workspace } = place.found;
    const { node } = place;
    const path = folderPathOf(place);

    if (node === null) {
        throw new Error(`"${id}" is the top of the docs, which stays.`);
    }

    const paths = [
        ...docPlaces(repo.root, workspace.id, path),
        repoRelative(repo.root, docLevelFile(repo.root, workspace.id, docPlace(path).parent)),
    ];

    return jsonResult(
        await writtenInRepo({
            repo,
            ended: context.ended,
            paths,
            change: () => ({ kind: 'delete-folder', name: node.title }),
            work: async () => {
                const own = basename(docLevelFile(repo.root, workspace.id, path));
                const held = await heldEntries(docFolderDir(repo.root, workspace.id, path), own);

                if (held > 0) {
                    throw new Error(
                        `"${id}" holds ${things(held)}. Delete them first with delete_doc and delete_folder, or move them out with move_node.`,
                    );
                }

                await deleteDocFolder(repo.root, workspace.id, path);

                return { deleted: id, name: node.title };
            },
        }),
    );
}
