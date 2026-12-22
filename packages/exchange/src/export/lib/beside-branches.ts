import { type BesideKind, besideKindOf, type OutlineNode } from '@mandor/interop-core';

import type { ChoiceNode } from '../../choice/lib/choice-state.js';

/** What gathers the nodes a collection takes along of its workspace: where it is served, and what to read. */
type BesideBranch = 'docs' | 'servers';

const BRANCHES = ['servers', 'docs'] as const satisfies readonly BesideBranch[];

const BRANCH_OF: Readonly<Record<BesideKind, BesideBranch>> = {
    connection: 'servers',
    doc: 'docs',
    environment: 'servers',
};

function branchOf({ kind }: OutlineNode): BesideBranch | undefined {
    const beside = besideKindOf(kind);

    return beside === undefined ? undefined : BRANCH_OF[beside];
}

/**
 * The outline of a collection as the export offers it: what the document takes along of the
 * workspace in a branch each, and below them the collection. The branches come first because a
 * collection runs long, and what is under it would never be seen. Each wears the glyph of what it
 * holds.
 */
export function besideBranches(
    nodes: readonly OutlineNode[],
    words: Readonly<Record<BesideBranch, string>>,
    drawn: (nodes: readonly OutlineNode[]) => ChoiceNode[],
): ChoiceNode[] {
    const branches = BRANCHES.map((branch) => ({
        branch,
        children: drawn(nodes.filter((node) => branchOf(node) === branch)),
    }));
    const rest = nodes.filter((node) => branchOf(node) === undefined);

    return [
        ...branches
            .filter(({ children }) => children.length > 0)
            .map(({ branch, children }) => ({
                children,
                icon: children[0]?.icon ?? null,
                id: `beside/${branch}`,
                label: words[branch],
                open: true,
                // With nothing under it to pick, the branch is barred too, and its nodes say why.
                reason: children.every(({ reason }) => reason !== undefined) ? '' : undefined,
            })),
        ...drawn(rest),
    ];
}
