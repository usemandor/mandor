import { fileExists, isFolder, itemFile } from '@mandor/store-fs';

import type { OneTarget } from '../address/one-target.js';
import type { McpContext } from './mcp-context.js';
import { findNode } from './node-place.js';
import { findWorkspace } from './served-workspace.js';

/** What a call names to export: a workspace, or one node of one by its id. */
export type ExportScope = { workspace?: string | undefined; id?: string | undefined };

async function nodeTarget(context: McpContext, id: string): Promise<OneTarget> {
    const { found, path } = await findNode(context, id);
    const { root } = found.repo;
    const { id: workspace } = found.workspace;
    const there =
        (await isFolder(root, workspace, path)) ||
        (await fileExists(itemFile(root, workspace, path)));

    if (!there) {
        throw new Error(
            `No collection, folder or request has the id "${id}". list_items gives the ids there are.`,
        );
    }

    return { found, path };
}

/** What an export takes out, the same place `mandor export` reaches by name. */
export async function exportTarget(
    context: McpContext,
    { workspace, id }: ExportScope,
): Promise<OneTarget> {
    if (id !== undefined && workspace === undefined) {
        return nodeTarget(context, id);
    }

    if (workspace !== undefined && id === undefined) {
        return { found: await findWorkspace(context, workspace), path: null };
    }

    throw new Error(
        'Pass "workspace" or "id", one of the two: a whole workspace, or one collection, folder or request by the id list_items gives.',
    );
}
