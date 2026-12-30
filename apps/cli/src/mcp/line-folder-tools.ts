import { basename, dirname } from 'node:path';

import { childPath, docPlace, newId } from '@mandor/schema';
import { repoRelative } from '@mandor/store-fs';
import type { CallToolResult } from '@modelcontextprotocol/server';

import type { NewGroup } from './folder-creation.js';
import { heldEntries, things } from './held-entries.js';
import { folderPathOf } from './line-folder-of.js';
import { findLine, lineIdOf } from './line-id.js';
import type { McpContext } from './mcp-context.js';
import { sameNameAs } from './same-name.js';
import { jsonResult } from './tool-result.js';
import type { TreeLine } from './tree-lines.js';
import { writtenInRepo } from './written-in-repo.js';

function childrenOf(line: TreeLine): readonly TreeLine[] {
    return 'children' in line ? line.children : [];
}

/** Makes a folder of docs or models in the top or in another one, as `create_folder` does. */
export async function createdLineFolder(
    context: McpContext,
    parent: string,
    { name, ...sent }: NewGroup,
): Promise<CallToolResult> {
    const settings = Object.keys(sent);
    const place = await findLine(context, parent);
    const { lines } = place;

    if (settings.length > 0) {
        throw new Error(
            `A folder of the ${lines.leaf}s has a name and no settings: leave out ${settings.join(', ')}.`,
        );
    }

    const { repo, workspace } = place.found;
    const holder = folderPathOf(place);
    const id = newId();
    const beside = place.node === null ? place.tree : childrenOf(place.node);
    const twins = beside.filter((line) => 'children' in line && line.title === name);
    const same = twins.map((line) => lineIdOf(lines, workspace.id, line.path));
    const paths = [
        ...lines.places(repo.root, workspace.id, childPath(holder, id)),
        repoRelative(repo.root, lines.levelFile(repo.root, workspace.id, holder)),
    ];

    return jsonResult(
        await writtenInRepo({
            repo,
            ended: context.ended,
            paths,
            change: () => ({ kind: 'create-folder', name }),
            work: async () => {
                const path = await lines.createFolder(repo.root, workspace.id, holder, {
                    id,
                    name,
                });

                return { id: lineIdOf(lines, workspace.id, path), ...sameNameAs(same) };
            },
        }),
    );
}

/** Deletes a folder that holds nothing: what goes is told one by one, with its hash. */
export async function deletedLineFolder(context: McpContext, id: string): Promise<CallToolResult> {
    const place = await findLine(context, id);
    const { repo, workspace } = place.found;
    const { lines, node } = place;
    const path = folderPathOf(place);

    if (node === null) {
        throw new Error(`"${id}" is the top of the ${lines.leaf}s, which stays.`);
    }

    const { parent } = docPlace(path);
    const paths = [
        ...lines.places(repo.root, workspace.id, path),
        repoRelative(repo.root, lines.levelFile(repo.root, workspace.id, parent)),
    ];

    return jsonResult(
        await writtenInRepo({
            repo,
            ended: context.ended,
            paths,
            change: () => ({ kind: 'delete-folder', name: node.title }),
            work: async () => {
                const own = lines.levelFile(repo.root, workspace.id, path);
                const held = await heldEntries(dirname(own), basename(own));

                if (held > 0) {
                    throw new Error(
                        `"${id}" holds ${things(held)}. Delete them first with ${lines.deleteTool} and delete_folder, or move them out with move_node.`,
                    );
                }

                await lines.deleteFolder(repo.root, workspace.id, path);

                return { deleted: lineIdOf(lines, workspace.id, path), name: node.title };
            },
        }),
    );
}
