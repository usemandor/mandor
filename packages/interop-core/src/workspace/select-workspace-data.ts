import type { CollectionItem } from '@mandor/schema';

import type { InteropScope } from '../scope/interop-scope.js';
import { childrenInOrder } from './children-in-order.js';
import type { WorkspaceData, WorkspaceFolderNode } from './workspace-data.js';
import { type BesideKind, workspaceDataInScope } from './workspace-data-in-scope.js';
import { withReachedModels } from './workspace-models.js';
import { withReachedResponses } from './workspace-responses.js';
import {
    collectionId,
    connectionId,
    docId,
    environmentId,
    folderId,
    itemId,
    SETTINGS_ID,
} from './outline-ids.js';

function itemsChosen(
    holder: string,
    items: readonly CollectionItem[],
    chosen: ReadonlySet<string>,
): CollectionItem[] {
    return items.filter((_item, index) => chosen.has(itemId(holder, index)));
}

/**
 * A level stays, with what it declares, while anything under it is chosen: what a request inherits
 * travels with it, so siblings go and ancestors never do. A level with nothing under it at all is
 * a leaf of the outline, and stays when it is chosen by itself.
 */
function levelChosen(
    level: WorkspaceFolderNode,
    id: string,
    chosen: ReadonlySet<string>,
): WorkspaceFolderNode[] {
    const kept = level.folders.map((folder, index) =>
        levelChosen(folder, folderId(id, index), chosen),
    );
    const folders = kept.flat();
    const items = itemsChosen(id, level.items, chosen);
    const empty = level.folders.length === 0 && level.items.length === 0;
    const stays = folders.length > 0 || items.length > 0 || (empty && chosen.has(id));

    return stays ? [{ ...level, folders, items, ...arrangedOf(level, kept, id, chosen) }] : [];
}

/** What stays of the arrangement of a level, so what is left keeps the order it had. */
function arrangedOf(
    level: WorkspaceFolderNode,
    kept: readonly (readonly WorkspaceFolderNode[])[],
    id: string,
    chosen: ReadonlySet<string>,
): Pick<WorkspaceFolderNode, 'sequence'> {
    if (level.sequence === undefined) {
        return {};
    }

    return {
        sequence: childrenInOrder<'folder' | 'item'>(level, {
            folder: (_folder, index) => ((kept[index] ?? []).length > 0 ? ['folder'] : []),
            item: (_item, index) => (chosen.has(itemId(id, index)) ? ['item'] : []),
        }),
    };
}

/** The auth of the workspace and the globals of its origin go together, and only when chosen. */
function settingsChosen(
    data: WorkspaceData,
    chosen: ReadonlySet<string>,
): Pick<WorkspaceData, 'auth' | 'globals'> {
    return chosen.has(SETTINGS_ID)
        ? { auth: data.auth, globals: data.globals }
        : { auth: undefined, globals: [] };
}

/** How many leaves a level holds, at any depth, itself counted. */
function levelLeaves(level: WorkspaceFolderNode): number {
    return level.folders.reduce((sum, folder) => sum + levelLeaves(folder), 1 + level.items.length);
}

/** How much of the workspace there is to choose: what a selection lacks shows in the count. */
function leavesOf({ docs, connections, environments, collections }: WorkspaceData): number {
    const listed = docs.length + connections.length + environments.length;

    return collections.reduce((sum, collection) => sum + levelLeaves(collection), listed);
}

/**
 * The workspace cut down to the leaves the user left marked, named by the routes the outline
 * handed out, and to what the scope covers: a collection export writes of the workspace only what
 * the format takes beside a collection, whatever the request names. What is not a leaf is not
 * asked: a folder with nothing marked under it is gone, and one that stays keeps what it declares.
 * A workspace that comes whole takes every model and shared response; part of it, or of one, the
 * ones it calls.
 */
export function selectWorkspaceData(
    data: WorkspaceData,
    chosen: ReadonlySet<string>,
    scope: InteropScope,
    beside: readonly BesideKind[] = [],
): WorkspaceData {
    const reached = workspaceDataInScope(data, scope, beside);
    const selected = {
        ...reached,
        ...settingsChosen(reached, chosen),
        docs: reached.docs.filter((doc) => chosen.has(docId(doc))),
        connections: reached.connections.filter((connection) =>
            chosen.has(connectionId(connection)),
        ),
        environments: reached.environments.filter((environment) =>
            chosen.has(environmentId(environment)),
        ),
        // Left out by itself, an environment still tells the address of a connection that leaves.
        connectionEnvironments: reached.connectionEnvironments ?? reached.environments,
        collections: reached.collections.flatMap((collection, index) =>
            levelChosen(collection, collectionId(index), chosen),
        ),
    };
    const whole = scope === 'workspace' && leavesOf(selected) === leavesOf(reached);

    return whole ? selected : withReachedModels(withReachedResponses(selected));
}
