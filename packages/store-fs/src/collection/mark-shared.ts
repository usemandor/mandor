import type { CollectionItemExample, CollectionNode, ResponseContent } from '@mandor/schema';

import { readResponseContents } from '../named-response/read-response.js';

type Contents = ReadonlyMap<string, ResponseContent>;

function calls({ shared }: CollectionItemExample): boolean {
    return shared === true;
}

function anyShared(node: CollectionNode): boolean {
    if (node.kind !== 'item') {
        return node.children.some(anyShared);
    }

    return node.examples?.some(calls) ?? false;
}

function marked(example: CollectionItemExample, contents: Contents): CollectionItemExample {
    const status = calls(example) ? contents.get(example.name)?.status : undefined;

    return status === undefined || status === '' ? example : { ...example, mark: status };
}

/** A copy: the nodes of items are kept by the listing, and what a response says can change. */
function withMarks(node: CollectionNode, contents: Contents): CollectionNode {
    if (node.kind !== 'item') {
        return { ...node, children: node.children.map((child) => withMarks(child, contents)) };
    }

    return node.examples === undefined
        ? node
        : { ...node, examples: node.examples.map((example) => marked(example, contents)) };
}

/**
 * The tree with the status of each shared response its items call, which only the response says.
 * A workspace that calls none reads no response file.
 */
export async function markShared(
    root: string,
    workspaceId: string,
    nodes: CollectionNode[],
): Promise<CollectionNode[]> {
    if (!nodes.some(anyShared)) {
        return nodes;
    }

    const contents = await readResponseContents(root, workspaceId);

    return nodes.map((node) => withMarks(node, contents));
}
