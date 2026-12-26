import {
    besideKindOf,
    type InteropScope,
    type OutlineLoss,
    type OutlineNode,
} from '@mandor/interop-core';

import type { ChoiceNode } from '../../choice/lib/choice-state.js';
import { besideBranches, type BranchWords } from './beside-branches.js';
import { byNamePath } from './by-name-path.js';
import { exportChoiceNodes } from './export-choice-nodes.js';
import { startsOutIds } from './marked-at-first.js';

/** An outline as the dialog offers it, under the one line that holds it all. */
export type OfferedTree = {
    /** The id main gave each node of the tree. */
    ids: ReadonlyMap<string, string>;
    /** The nodes nobody asked for, which start unmarked. */
    startsOut: readonly string[];
    top: ChoiceNode;
};

type ExportTreeOptions = {
    lossWords: (loss: OutlineLoss) => string;
    /** The name of what is exported: the workspace, or the collection. */
    name: string;
    scope: InteropScope;
    words: BranchWords & Readonly<{ settings: string }>;
};

/** What the lines of a top are made of: the outline that is no branch, the branches, the name. */
type Parts = {
    branches: readonly ChoiceNode[];
    drawn: (nodes: readonly OutlineNode[]) => ChoiceNode[];
    name: string;
    rest: readonly OutlineNode[];
};

/** A top is barred as any branch is: when nothing under it can be chosen. */
function topReason(children: readonly ChoiceNode[], own: string | undefined): string | undefined {
    if (children.length === 0) {
        return own;
    }

    return children.every(({ reason }) => reason !== undefined) ? '' : undefined;
}

/** A node with every branch under it open. */
function opened(node: ChoiceNode): ChoiceNode {
    return { ...node, children: node.children.map(opened), open: true };
}

/**
 * A collection is its own top line: what it takes along first, then what it holds, all open. An
 * empty one is chosen by itself: what it takes along does not say whether the collection leaves.
 */
function collectionTop({ branches, drawn, name, rest }: Parts): ChoiceNode {
    const [collection] = drawn(rest.filter(({ kind }) => kind === 'collection'));
    const others = drawn(rest.filter(({ kind }) => kind !== 'collection'));
    const held = collection?.children.map(opened) ?? [];
    const children = [...branches, ...others, ...held];
    const self = collection !== undefined && collection.reason === undefined && held.length === 0;

    return {
        icon: 'collection',
        id: '',
        label: name,
        ...collection,
        children,
        reason: self ? undefined : topReason(children, collection?.reason),
        self,
    };
}

/** A workspace holds its settings, what stands beside its collections, and them, all folded. */
function workspaceTop({ branches, drawn, name, rest }: Parts): ChoiceNode {
    const settings = drawn(rest.filter(({ kind }) => kind === 'settings'));
    const collections = drawn(rest.filter(({ kind }) => kind !== 'settings'));
    const children = [...settings, ...branches, ...collections];

    // An empty workspace has nothing to choose, and the top line says so by itself.
    return {
        children,
        icon: 'workspace',
        id: '',
        label: name,
        reason: topReason(children, ''),
    };
}

const TOPS: Readonly<Record<InteropScope, (parts: Parts) => ChoiceNode>> = {
    collection: collectionTop,
    workspace: workspaceTop,
};

/** The outline main sends, laid out as its scope asks and named by the way to each node. */
export function exportTree(
    outline: readonly OutlineNode[],
    { lossWords, name, scope, words }: ExportTreeOptions,
): OfferedTree {
    const drawn = (nodes: readonly OutlineNode[]): ChoiceNode[] =>
        exportChoiceNodes(nodes, { settings: words.settings }, lossWords);
    const rest = outline.filter(({ kind }) => besideKindOf(kind) === undefined);
    const branches = besideBranches(outline, scope, words, drawn);
    const said = [...rest.filter(({ kind }) => kind === 'settings'), ...branches];
    const { ids, top } = byNamePath(
        TOPS[scope]({ branches, drawn, name, rest }),
        new Set(said.map(({ id }) => id)),
    );
    const out = startsOutIds(outline, scope);
    const startsOut = [...ids].filter(([, id]) => out.has(id)).map(([path]) => path);

    return { ids, startsOut, top };
}
