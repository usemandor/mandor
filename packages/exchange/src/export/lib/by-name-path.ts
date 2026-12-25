import type { ChoiceNode } from '../../choice/lib/choice-state.js';

/**
 * The tree with each node known by the names that lead to it, two of one name beside each other
 * told apart by their order, and the id main gave each. The ids of main name places of one read;
 * what a person unmarked or folded has to be found again in the next one.
 */
export function byNamePath(top: ChoiceNode): {
    ids: ReadonlyMap<string, string>;
    top: ChoiceNode;
} {
    const ids = new Map<string, string>();

    function named(nodes: readonly ChoiceNode[], parent: string): ChoiceNode[] {
        const seen = new Map<string, number>();

        return nodes.map((node) => {
            const nth = seen.get(node.label) ?? 0;
            // A quoted name ends where its quote says, so no two ways down spell the same.
            const path = `${parent}/${JSON.stringify(node.label)}${String(nth)}`;

            seen.set(node.label, nth + 1);
            ids.set(path, node.id);

            return { ...node, children: named(node.children, path), id: path };
        });
    }

    const [renamed = top] = named([top], '');

    return { ids, top: renamed };
}
