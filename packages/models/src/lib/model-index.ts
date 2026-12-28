import type { ModelNode } from '@mandor/schema';

/** A model as it is told of by name: the folder it is read in, and what it says of itself. */
export type ModelPlace = {
    name: string;
    /** The name of the folder that holds it; absent at the top. */
    folder?: string | undefined;
    description?: string | undefined;
};

const indexes = new WeakMap<readonly ModelNode[], ReadonlyMap<string, ModelPlace>>();

function placesOf(nodes: readonly ModelNode[], folder: string | undefined): ModelPlace[] {
    return nodes.flatMap((node) => {
        if (node.kind === 'folder') {
            return placesOf(node.children, node.title);
        }

        // A file that repeats the name of another is not the model the name calls.
        if (node.duplicate === true) {
            return [];
        }

        return [{ name: node.name, folder, description: node.description }];
    });
}

/**
 * The models of a tree by name, in the order it shows them. Built once per tree, however many
 * editors ask.
 */
export function modelIndex(nodes: readonly ModelNode[]): ReadonlyMap<string, ModelPlace> {
    const built = indexes.get(nodes);

    if (built !== undefined) {
        return built;
    }

    const index = new Map(placesOf(nodes, undefined).map((place) => [place.name, place]));

    indexes.set(nodes, index);

    return index;
}
