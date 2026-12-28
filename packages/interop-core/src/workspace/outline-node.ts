import {
    type OutlineKind,
    type OutlineLoss,
    type UnwrittenKinds,
    unwrittenReasonOf,
} from './outline-kind.js';

/**
 * One node of what a workspace would export. A node with a `reason` is left out: the reason is
 * the format's, and an empty one is a branch with nothing left to write under it.
 */
export type OutlineNode = {
    children: OutlineNode[];
    /** A message the server sends, which wears the mark of what comes in. */
    direction?: 'incoming' | undefined;
    id: string;
    kind: OutlineKind;
    label: string;
    /** The method of a request, which the tree wears in place of a glyph; other nodes carry none. */
    mark?: string | undefined;
    /** Why it does not leave; empty when a branch is barred only because its children are. */
    reason?: OutlineLoss | '' | undefined;
    /** What the format does not keep of this level, or keeps somewhere else. It is still written. */
    unkept?: OutlineLoss[] | undefined;
};

/** A leaf answers for its kind; a branch is barred, wordless, when every child under it is. */
function reasonOf(
    own: OutlineLoss | undefined,
    children: readonly OutlineNode[],
): OutlineNode['reason'] {
    if (children.length === 0) {
        return own;
    }

    return children.every((child) => child.reason !== undefined) ? '' : undefined;
}

/** A node of the outline: what it is and says, barred when its kind has no place in the format. */
export function nodeOf(
    base: Pick<OutlineNode, 'id' | 'kind' | 'label' | 'mark' | 'unkept'>,
    children: OutlineNode[],
    unwritten: UnwrittenKinds,
): OutlineNode {
    const reason = reasonOf(unwrittenReasonOf(base.kind, unwritten), children);

    return { ...base, children, ...(reason === undefined ? {} : { reason }) };
}

/** The node barred for a reason of its own, when its kind has a place and this one still does not leave. */
export function barredFor(node: OutlineNode, reason: OutlineLoss | undefined): OutlineNode {
    return node.reason === undefined && reason !== undefined ? { ...node, reason } : node;
}
