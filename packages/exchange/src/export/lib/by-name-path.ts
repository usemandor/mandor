import type { ChoiceNode } from '../../choice/lib/choice-state.js';

/**
 * The tree with each node known by the names that lead to it, two of one name beside each other
 * told apart by their order, and the id main gave each. The ids of main name places of one read;
 * what a person unmarked or folded has to be found again in the next one. `said` are the ids of the
 * lines the window names: one goes by its id, and a folder called like it never takes its place.
 */
export function byNamePath(
    top: ChoiceNode,
    said: ReadonlySet<string> = new Set(),
): {
    ids: ReadonlyMap<string, string>;
    top: ChoiceNode;
} {
    const ids = new Map<string, string>();

    function wayTo({ id, label }: ChoiceNode, seen: Map<string, number>): string {
        if (said.has(id)) {
            return id;
        }

        const nth = seen.get(label) ?? 0;

        seen.set(label, nth + 1);

        // A quoted name ends where its quote says, so no two ways down spell the same.
        return `${JSON.stringify(label)}${String(nth)}`;
    }

    function named(nodes: readonly ChoiceNode[], parent: string): ChoiceNode[] {
        const seen = new Map<string, number>();

        return nodes.map((node) => {
            const path = `${parent}/${wayTo(node, seen)}`;

            ids.set(path, node.id);

            return { ...node, children: named(node.children, path), id: path };
        });
    }

    const [renamed = top] = named([top], '');

    return { ids, top: renamed };
}
