import { writtenLevelNames } from '@mandor/runner';
import { childPath, newId } from '@mandor/schema';
import {
    createCollection,
    createCollectionFolder,
    nodePlaces,
    writeFolderSettings,
} from '@mandor/store-fs';
import type { CallToolResult } from '@modelcontextprotocol/server';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import type { FolderSettingsSent } from './folder-inputs.js';
import { newSettings } from './folder-settings-tools.js';
import { heldHash } from './held-settings.js';
import type { McpContext } from './mcp-context.js';
import { assertGroup, findNode, nodeIdOf } from './node-place.js';
import { foldersCalled, sameNameAs } from './same-name.js';
import { findWorkspace } from './served-workspace.js';
import { jsonResult } from './tool-result.js';
import { writtenInRepo } from './written-in-repo.js';

/** A new collection or folder: its name, and the settings it starts with. */
export type NewGroup = FolderSettingsSent & { name: string };

/** What the write of a new group answers, its twins told by their ids. */
async function madeGroup(found: FoundWorkspace, path: string, twins: readonly string[]) {
    const { id } = found.workspace;

    return {
        id: nodeIdOf(id, path),
        hash: await heldHash({ found, path }),
        ...sameNameAs(twins.map((twin) => nodeIdOf(id, twin))),
    };
}

/** The answer of a new group with what it says that nothing defines. */
async function told(found: FoundWorkspace, path: string, made: object): Promise<CallToolResult> {
    const { repo, workspace } = found;
    const names = await writtenLevelNames({ root: repo.root, workspaceId: workspace.id, path });

    return jsonResult({ ...made, ...names });
}

/**
 * Makes a collection with everything it says about itself, in one commit. The settings are
 * checked first, so a bad one leaves nothing written.
 */
export async function createdCollection(
    context: McpContext,
    written: string,
    { name, ...sent }: NewGroup,
): Promise<CallToolResult> {
    const found = await findWorkspace(context, written);
    const { repo, workspace } = found;
    const keys = newSettings(found, name, sent);
    const id = newId();
    const made = await writtenInRepo({
        repo,
        ended: context.ended,
        paths: nodePlaces(repo.root, workspace.id, id),
        change: () => ({ kind: 'create-folder', name }),
        work: async () => {
            const top = { root: repo.root, workspaceId: workspace.id, parent: '' };
            const twins = await foldersCalled(top, name);
            const path = await createCollection(repo.root, workspace.id, { id, name });

            await writeFolderSettings(repo.root, workspace.id, path, keys);

            return madeGroup(found, path, twins);
        },
    });

    return told(found, id, made);
}

/** Makes a folder inside a collection or folder, as `createdCollection` makes a collection. */
export async function createdFolder(
    context: McpContext,
    parent: string,
    { name, ...sent }: NewGroup,
): Promise<CallToolResult> {
    const place = await findNode(context, parent);
    const { found } = place;
    const { repo, workspace } = found;
    const keys = newSettings(found, name, sent);
    const id = newId();
    const made = await writtenInRepo({
        repo,
        ended: context.ended,
        paths: nodePlaces(repo.root, workspace.id, childPath(place.path, id)),
        change: () => ({ kind: 'create-folder', name }),
        work: async () => {
            await assertGroup(place);

            const holder = { root: repo.root, workspaceId: workspace.id, parent: place.path };
            const twins = await foldersCalled(holder, name);
            const path = await createCollectionFolder(repo.root, workspace.id, place.path, {
                id,
                name,
            });

            await writeFolderSettings(repo.root, workspace.id, path, keys);

            return madeGroup(found, path, twins);
        },
    });

    return told(found, childPath(place.path, id), made);
}
