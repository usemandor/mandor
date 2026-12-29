import { addResponseToRequests, isFolder, nodePlaces, readItem } from '@mandor/store-fs';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import type { McpContext } from './mcp-context.js';
import { findNode, type NodePlace } from './node-place.js';

/** The workspace of a shared response, and the place whose requests will call it, when named. */
export type Calling = { found: FoundWorkspace; under: NodePlace | undefined };

/** The request, folder or collection of this workspace the response is put on. */
export async function placeToCall(
    context: McpContext,
    found: FoundWorkspace,
    written: string,
): Promise<NodePlace> {
    const place = await findNode(context, written);
    const { root } = found.repo;
    const workspaceId = found.workspace.id;
    const isHere = place.found.workspace.id === workspaceId && place.found.repo.root === root;

    if (!isHere) {
        throw new Error(`"${written}" is in another workspace than the shared response.`);
    }

    if (!(await isFolder(root, workspaceId, place.path))) {
        await readItem(root, workspaceId, place.path).catch((cause: unknown) => {
            throw new Error(
                `"${written}" is no collection, folder or request. list_items gives the ones there are.`,
                { cause },
            );
        });
    }

    return place;
}

/** Has the requests under the place call it; nothing is said when none was named. */
export async function addedTo({ found, under }: Calling, name: string): Promise<object> {
    if (under === undefined) {
        return {};
    }

    const { paths, had } = await addResponseToRequests(
        found.repo.root,
        found.workspace.id,
        name,
        under.path,
    );

    return { added: paths.length, had };
}

export function underPaths({ found, under }: Calling): string[] {
    return under === undefined ? [] : nodePlaces(found.repo.root, found.workspace.id, under.path);
}
