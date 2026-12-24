import {
    type BesideKind,
    besideKindOf,
    type InteropScope,
    type OutlineNode,
} from '@mandor/interop-core';

import { pickableIds, type ChoiceNode } from '../../choice/lib/choice-state.js';

/**
 * What an export offers unmarked. A collection was asked for, and its docs and connections were
 * not: they are the workspace's, and leave when somebody says so. Its environments start marked,
 * because without the address of one the document describes an API and not where it is.
 */
const STARTS_OUT: Readonly<Record<InteropScope, ReadonlySet<BesideKind | undefined>>> = {
    collection: new Set(['connection', 'doc']),
    workspace: new Set(),
};

/** The ids the dialog opens with marked: everything that can leave, save what starts out. */
export function markedAtFirst(
    outline: readonly OutlineNode[],
    offered: readonly ChoiceNode[],
    scope: InteropScope,
): Set<string> {
    const out = new Set(
        outline.filter(({ kind }) => STARTS_OUT[scope].has(besideKindOf(kind))).map(({ id }) => id),
    );

    return new Set(offered.flatMap(pickableIds).filter((id) => !out.has(id)));
}
