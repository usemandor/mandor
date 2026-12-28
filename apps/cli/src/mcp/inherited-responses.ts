import {
    type CollectionItem,
    effectiveItemKind,
    type FolderChainLevel,
    itemParentOf,
    parseSendableItem,
    type RequestResponse,
    requestResponses,
} from '@mandor/schema';
import { readFolderChain } from '@mandor/store-fs';

import { keepsExamples } from './example-change.js';
import { nodeIdOf, type NodePlace } from './node-place.js';

/** A response an item takes from above, told short: which one, and where it is written. */
type Inherited = { status: string; name: string; from: string; fromId: string };

/** Nothing of a response of the request's own: only what a folder above wrote is told. */
function toldFromAbove(
    workspaceId: string,
    { example: { status, name }, from }: RequestResponse<FolderChainLevel>,
): Inherited[] {
    if (from?.place.kind !== 'folder') {
        return [];
    }

    return [{ status, name, from: from.name, fromId: nodeIdOf(workspaceId, from.place.path) }];
}

/**
 * The responses a request gets from its collection and folders, apart from its own and never
 * whole: get_folder of `fromId` reads one. Nothing of an item that keeps no examples, or that
 * takes none.
 */
export async function inheritedResponses(
    { found, path }: NodePlace,
    item: CollectionItem,
): Promise<{ inherited?: Inherited[] }> {
    if (!keepsExamples(effectiveItemKind(item.kind, item.body))) {
        return {};
    }

    const { repo, workspace } = found;
    const levels = await readFolderChain(repo.root, workspace.id, itemParentOf(path));
    const inherited = requestResponses(levels, parseSendableItem(item)).flatMap((response) =>
        toldFromAbove(workspace.id, response),
    );

    return inherited.length === 0 ? {} : { inherited };
}
