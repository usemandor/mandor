import type { OutlineKind, OutlineNode } from '@mandor/interop-core';

import type { ChoiceNode } from '../../choice/lib/choice-state.js';

/** What gathers the nodes a collection takes along of its workspace: where it is served, and what to read. */
type BesideBranch = 'docs' | 'servers';

const BRANCHES = ['servers', 'docs'] as const satisfies readonly BesideBranch[];

const KINDS: Readonly<Record<BesideBranch, ReadonlySet<OutlineKind>>> = {
    docs: new Set(['doc']),
    servers: new Set(['connection', 'environment', 'graphql', 'socketio']),
};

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
        children: drawn(nodes.filter(({ kind }) => KINDS[branch].has(kind))),
    }));
    const rest = nodes.filter(({ kind }) => !BRANCHES.some((branch) => KINDS[branch].has(kind)));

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
