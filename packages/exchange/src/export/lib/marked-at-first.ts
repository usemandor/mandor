import {
    type BesideKind,
    besideKindOf,
    type InteropScope,
    type OutlineNode,
} from '@mandor/interop-core';

/**
 * What an export offers unmarked. A collection was asked for, and its docs and connections were
 * not: they are the workspace's, and leave when somebody says so. Its environments start marked,
 * because without the address of one the document describes an API and not where it is.
 */
const STARTS_OUT: Readonly<Record<InteropScope, ReadonlySet<BesideKind | undefined>>> = {
    collection: new Set(['connection', 'doc']),
    workspace: new Set(),
};

function idsUnder({ children, id }: OutlineNode): string[] {
    return [id, ...children.flatMap(idsUnder)];
}

/** The ids of the outline that the dialog opens unmarked; everything else opens marked. */
export function startsOutIds(
    outline: readonly OutlineNode[],
    scope: InteropScope,
): ReadonlySet<string> {
    return new Set(
        outline.filter(({ kind }) => STARTS_OUT[scope].has(besideKindOf(kind))).flatMap(idsUnder),
    );
}
