import {
    type BesideKind,
    besideKindOf,
    type InteropScope,
    type OutlineNode,
} from '@mandor/interop-core';

import type { ChoiceNode } from '../../choice/lib/choice-state.js';

/** What gathers the nodes that are not collections: by what they are to whoever chooses. */
type BesideBranch = 'connections' | 'docs' | 'environments' | 'servers';

/** The name of each branch, in the language of the window. */
export type BranchWords = Readonly<Record<BesideBranch, string>>;

type Grouping = {
    order: readonly BesideBranch[];
    of: Readonly<Record<BesideKind, BesideBranch>>;
};

/** A collection takes along where it is served and what to read; a workspace lists what it has. */
const GROUPINGS: Readonly<Record<InteropScope, Grouping>> = {
    collection: {
        order: ['servers', 'docs'],
        of: { connection: 'servers', doc: 'docs', environment: 'servers' },
    },
    workspace: {
        order: ['environments', 'connections', 'docs'],
        of: { connection: 'connections', doc: 'docs', environment: 'environments' },
    },
};

/** The branches whose first node may be a folder of them, so their glyph is named here. */
const BRANCH_ICONS: Partial<Record<BesideBranch, ChoiceNode['icon']>> = { docs: 'doc' };

/** Any other wears the glyph of what it holds; one of connections wears no protocol's mark. */
function branchIconOf(first: ChoiceNode | undefined): ChoiceNode['icon'] {
    if (first?.transport !== undefined) {
        return 'connection';
    }

    return first?.icon ?? null;
}

/**
 * One branch for each sort of thing that stands beside the collections, the empty ones left out.
 * They come before the collections because a collection runs long, and what is under it would
 * never be seen.
 */
export function besideBranches(
    nodes: readonly OutlineNode[],
    scope: InteropScope,
    words: BranchWords,
    drawn: (nodes: readonly OutlineNode[]) => ChoiceNode[],
): ChoiceNode[] {
    const { of, order } = GROUPINGS[scope];
    const branches = order.map((branch) => ({
        branch,
        children: drawn(
            nodes.filter(({ kind }) => {
                const beside = besideKindOf(kind);

                return beside !== undefined && of[beside] === branch;
            }),
        ),
    }));

    return branches
        .filter(({ children }) => children.length > 0)
        .map(({ branch, children }) => ({
            children,
            icon: BRANCH_ICONS[branch] ?? branchIconOf(children[0]),
            id: `beside/${branch}`,
            label: words[branch],
            // With nothing under it to pick, the branch is barred too, and its nodes say why.
            reason: children.every(({ reason }) => reason !== undefined) ? '' : undefined,
        }));
}
