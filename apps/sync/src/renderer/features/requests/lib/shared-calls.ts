import { nodeAt } from '@mandor/collections';
import {
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    REQUEST_ITEM_KIND,
    exampleKey,
    type CollectionItemExample,
    type CollectionItemNode,
    type CollectionNode,
} from '@mandor/schema';

/** The kinds of item that answer with examples, as the disk takes a shared response on them. */
const ANSWERING: ReadonlySet<string> = new Set([
    REQUEST_ITEM_KIND,
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
]);

/** A shared response as a row of the tree shows it under a request that calls it. */
export type CalledResponse = { name: string; status: string };

function answeringWithin(node: CollectionNode): CollectionItemNode[] {
    if (node.kind !== 'item') {
        return node.children.flatMap(answeringWithin);
    }

    return ANSWERING.has(node.itemKind) ? [node] : [];
}

/** The requests at or under a path of the tree: the ones a response can be put on at once. */
export function requestsAt(nodes: readonly CollectionNode[], path: string): CollectionItemNode[] {
    const node = nodeAt(nodes, path);

    return node === null ? [] : answeringWithin(node);
}

export function callsResponse(node: CollectionItemNode, name: string): boolean {
    return node.examples?.some((each) => each.shared === true && each.name === name) ?? false;
}

function calling(
    examples: readonly CollectionItemExample[],
    { name, status }: CalledResponse,
): CollectionItemExample[] {
    return [...examples, { key: exampleKey(name), mark: status, name, shared: true }];
}

/** The examples of a request once it calls the response. */
export function withCall(
    node: CollectionItemNode,
    response: CalledResponse,
): CollectionItemExample[] {
    const examples = node.examples ?? [];

    return callsResponse(node, response.name) ? examples : calling(examples, response);
}

/** The examples of a request once it stops calling the response. */
export function withoutCall(node: CollectionItemNode, name: string): CollectionItemExample[] {
    return (node.examples ?? []).filter((each) => each.shared !== true || each.name !== name);
}

/** The examples of a request with one of them said another way. */
export function withExample(
    node: CollectionItemNode,
    key: string,
    said: Partial<CollectionItemExample>,
): CollectionItemExample[] {
    return (node.examples ?? []).map((each) => (each.key === key ? { ...each, ...said } : each));
}

/**
 * The tree with the examples of some requests drawn anew, before disk says so. A branch nothing
 * changes in is the same branch.
 */
export function withExamples(
    nodes: CollectionNode[],
    paths: ReadonlySet<string>,
    examplesOf: (node: CollectionItemNode) => CollectionItemExample[],
): CollectionNode[] {
    return nodes.map((node) => {
        if (node.kind !== 'item') {
            return { ...node, children: withExamples(node.children, paths, examplesOf) };
        }

        if (!paths.has(node.path)) {
            return node;
        }

        const examples = examplesOf(node);

        return { ...node, examples: examples.length === 0 ? undefined : examples };
    });
}
