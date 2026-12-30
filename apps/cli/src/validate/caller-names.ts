import { basename } from 'node:path';

import {
    type CollectionNode,
    modelNameOfFile,
    responseNameOfFile,
    type Workspace,
} from '@mandor/schema';
import {
    COLLECTION_DEFINITION_FILE,
    FOLDER_FILE,
    listConnections,
    readCollectionTree,
} from '@mandor/store-fs';

import { markedName } from '../address/marked-name.js';

/** The file that holds what a node of each kind writes, by its path in the tree. */
const FILES: Record<CollectionNode['kind'], (path: string) => string> = {
    item: (path) => `${path}.yaml`,
    folder: (path) => `${path}/${FOLDER_FILE}`,
    collection: (path) => `${path}/${COLLECTION_DEFINITION_FILE}`,
};

/** Each file under those nodes with the address that says its node. */
function addressed(nodes: readonly CollectionNode[], above: string): [string, string][] {
    return nodes.flatMap((node) => {
        const mark = 'mark' in node ? node.mark : undefined;
        const address = `${above}/${markedName(node.name, mark)}`;
        const under = 'children' in node ? addressed(node.children, address) : [];

        return [[FILES[node.kind](node.path), address], ...under];
    });
}

/**
 * What a finding calls the file of a workspace that writes it, by its path from the repo: a
 * request or a level by its address, a model or a shared response by its name. A file that is
 * none of those keeps its path.
 */
export async function callerNames(
    root: string,
    { id, name }: Pick<Workspace, 'id' | 'name'>,
): Promise<(path: string) => string> {
    const under = `workspaces/${id}`;
    const { nodes } = await readCollectionTree(root, id);
    const { connections } = await listConnections(root, id);
    const names = new Map<string, string>([
        ...addressed(nodes, name).map(
            ([file, address]) => [`${under}/collections/${file}`, address] as const,
        ),
        ...connections.map(
            (each) => [`${under}/connections/${each.id}.yaml`, `${name}/${each.name}`] as const,
        ),
    ]);

    return (path) => {
        const file = basename(path);

        return names.get(path) ?? modelNameOfFile(file) ?? responseNameOfFile(file) ?? path;
    };
}
