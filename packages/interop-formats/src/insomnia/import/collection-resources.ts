import {
    collectionResourceOf,
    degradation,
    type Degradation,
    type ImportResource,
    type TakenRoutes,
    type TreeMakers,
    treeResourcesOf,
    type TreeWalk,
} from '@mandor/interop-core';

import type {
    InsomniaDocument,
    InsomniaFolder,
    InsomniaNode,
    InsomniaRequest,
} from '../document/insomnia-tree.js';
import { folderResourceOf } from './folder-resource.js';
import { type IsConnection, isWebSocket } from './is-connection.js';
import { requestResourceOf } from './request-resource.js';
import { baseVariablesOf } from './environment-resources.js';

/** One folder or request per node, parents first; siblings share a directory, so one id each. */
function resourcesOf(
    nodes: readonly InsomniaNode[],
    { parent, isConnection }: { parent: string; isConnection: IsConnection },
    walk: TreeWalk,
): ImportResource[] {
    const makers: TreeMakers<InsomniaFolder, InsomniaRequest> = {
        request: requestResourceOf,
        folder: folderResourceOf,
        inside: (folder, route, inner) =>
            resourcesOf(folder.children, { parent: route, isConnection }, inner),
    };
    // A WebSocket request is never of the tree, whatever the app takes for its connections.
    const tree = nodes.filter(
        (node): node is InsomniaFolder | InsomniaRequest =>
            node.kind !== 'websocket' && !isConnection(node),
    );

    return tree.flatMap((node) => treeResourcesOf(node, parent, walk, makers));
}

function skippedText(kind: string, name: string): Degradation {
    return degradation('kindLeftOut', { kind: kind.replaceAll('_', ' '), name });
}

/**
 * The collection a document is: one collection named and described as the document said, then
 * its folders and requests inside it. The nodes that are connections of the workspace are not
 * part of it. What the document held that is neither is said on the
 * collection, one line each.
 */
export function collectionResourcesOf(
    document: InsomniaDocument,
    isConnection: IsConnection = isWebSocket,
): ImportResource[] {
    const base = baseVariablesOf(document);
    const collection = collectionResourceOf({
        name: document.name,
        description: document.description === '' ? undefined : document.description,
        variables: base.variables,
        origin: { kind: 'insomnia', sourceId: document.sourceId },
    });
    const taken: TakenRoutes = new Map();
    const degradations = [
        ...base.degradations,
        ...document.skipped.map(({ kind, name }) => skippedText(kind, name)),
    ];

    return [
        { ...collection, degradations },
        ...resourcesOf(
            document.children,
            { parent: collection.route, isConnection },
            { sourceId: document.sourceId, taken },
        ),
    ];
}
