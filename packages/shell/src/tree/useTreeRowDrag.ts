import { combine } from '@atlaskit/pragmatic-drag-and-drop/utils/combine';
import {
    draggable,
    dropTargetForElements,
    type ElementDragPayload,
} from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import {
    attachInstruction,
    extractInstruction,
    type Instruction,
    type ItemMode,
} from '@atlaskit/pragmatic-drag-and-drop-hitbox/tree-item';
import { TREE_INDENT } from '@mandor/ui';
import { useEffect, useEffectEvent, useState } from 'react';

import { spotOfDrop } from './spot-of-drop.js';
import { topmostNodes } from './topmost-nodes.js';
import { isWithin, type PathNode } from './tree-paths.js';
import type { SpotRule, TreeSpot } from './tree-spot.js';

/** Where the row draws the mark of a drop it is under: a line over it, under it, or a fill. */
export type RowDropMark = 'above' | 'below' | 'inside';

type Data = Record<string | symbol, unknown>;

/** One row of a tree, as something to take and something to drop on. */
export type TreeRowDrag<N> = {
    /** The tree the row is of: what is carried out of one tree is nothing to another. */
    tree: string;
    level: number;
    mode: ItemMode;
    node: N;
    /** The tree as it is now. */
    nodes: () => readonly N[];
    /** What a drag that starts on this row carries. */
    taken: () => string[];
    allows?: SpotRule<N> | undefined;
    place: (dragged: N[], spot: TreeSpot) => void;
    /** Something from outside the tree the row takes into itself. */
    foreign?: { takes: (data: Data) => boolean; land: (data: Data) => void } | undefined;
};

/** The mark of each reading of the hitbox; a reparent lands under the row, like a reorder below. */
const MARK_OF_INSTRUCTION: Readonly<Record<Instruction['type'], RowDropMark | null>> = {
    'reorder-above': 'above',
    'reorder-below': 'below',
    'make-child': 'inside',
    reparent: 'below',
    // A blocked instruction marks nothing: the row says «not here» by staying as it was.
    'instruction-blocked': null,
};

/** What the drag carries is the paths of the nodes it took, and nothing else travels with it. */
function pathsIn(data: Data, tree: string): string[] {
    const paths = data['tree'] === tree ? data['paths'] : undefined;

    return Array.isArray(paths) ? paths.filter((path) => typeof path === 'string') : [];
}

/** A row takes the drop unless it is one of the nodes carried, or sits inside one of them. */
function takesDrop(paths: readonly string[], path: string): boolean {
    return paths.length > 0 && !paths.some((one) => isWithin(path, one));
}

/** What a drop of the carried nodes would do here: nothing when the tree refuses it. */
function landingOf<N extends PathNode<N>>(row: TreeRowDrag<N>, source: Data, data: Data) {
    const nodes = row.nodes();
    const dragged = topmostNodes(nodes, pathsIn(source, row.tree));
    const instruction = extractInstruction(data);

    if (instruction === null || dragged.length === 0) {
        return null;
    }

    const drop = { nodes, dragged, target: row.node, allows: row.allows };
    const spot = spotOfDrop(drop, instruction);

    return spot === null ? null : { dragged, spot, mark: MARK_OF_INSTRUCTION[instruction.type] };
}

/**
 * Taking a row that is among the ones taken carries all of them, the way the Delete key acts on
 * them all. The hitbox turns the pointer into an instruction —over, under, inside, or out to a
 * level above— and the drop is the only moment anything is written: a gesture that is cancelled,
 * or let go elsewhere, costs nothing.
 */
export function useTreeRowDrag<N extends PathNode<N>>(
    element: HTMLElement | null,
    row: TreeRowDrag<N>,
): RowDropMark | null {
    const [mark, setMark] = useState<RowDropMark | null>(null);
    const { tree, level, mode, node } = row;

    const carried = useEffectEvent(() => ({ tree, paths: row.taken() }));
    const takes = useEffectEvent(
        (source: ElementDragPayload) =>
            takesDrop(pathsIn(source.data, tree), node.path) ||
            row.foreign?.takes(source.data) === true,
    );
    const markOf = useEffectEvent((source: ElementDragPayload, data: Data) => {
        if (row.foreign?.takes(source.data) === true) {
            return 'inside';
        }

        return landingOf(row, source.data, data)?.mark ?? null;
    });
    const land = useEffectEvent((source: ElementDragPayload, data: Data) => {
        if (row.foreign?.takes(source.data) === true) {
            row.foreign.land(source.data);

            return;
        }

        const landing = landingOf(row, source.data, data);

        if (landing !== null) {
            row.place(landing.dragged, landing.spot);
        }
    });
    // Only a folder can take something inside it, so over a leaf that reading is taken out.
    const isLeaf = node.children === undefined;
    const { path } = node;

    useEffect(() => {
        if (element === null) {
            return undefined;
        }

        return combine(
            draggable({ element, getInitialData: () => carried() }),
            dropTargetForElements({
                canDrop: ({ source }) => takes(source),
                element,
                getData: ({ element: over, input }) =>
                    attachInstruction(
                        { path },
                        {
                            block: isLeaf ? ['make-child'] : [],
                            currentLevel: level,
                            element: over,
                            indentPerLevel: TREE_INDENT,
                            input,
                            mode,
                        },
                    ),
                // The mark follows the same reading the drop does, so a destination the shape
                // of the tree refuses never glows as if it would take one.
                onDrag: ({ self, source }) => {
                    setMark(markOf(source, self.data));
                },
                onDragLeave: () => {
                    setMark(null);
                },
                onDrop: ({ self, source }) => {
                    setMark(null);
                    land(source, self.data);
                },
            }),
        );
    }, [element, level, mode, isLeaf, path]);

    return mark;
}
