import type { Instruction } from '@atlaskit/pragmatic-drag-and-drop-hitbox/tree-item';

import { cutPath, siblingsIn, type PathNode } from './tree-paths.js';
import { keyAfter, spotHolds, type SpotRule, type TreeSpot } from './tree-spot.js';

/** A drag over one row: the tree, what is carried and the row under the pointer. */
export type TreeDrop<N> = {
    nodes: readonly N[];
    dragged: readonly N[];
    target: N;
    allows?: SpotRule<N> | undefined;
};

type InstructionOf<T extends Instruction['type']> = Extract<Instruction, { type: T }>;

/** The siblings of a folder as they will look once the dragged nodes have left them. */
function without<N extends PathNode<N>>({ nodes, dragged }: TreeDrop<N>, parent: string): N[] {
    const gone = new Set(dragged.map((node) => node.path));

    return siblingsIn(nodes, parent).filter((node) => !gone.has(node.path));
}

function spotAbove<N extends PathNode<N>>({ target }: TreeDrop<N>): TreeSpot {
    const { parent, key } = cutPath(target.path);

    return { parent, before: key };
}

function spotBelow<N extends PathNode<N>>(drop: TreeDrop<N>): TreeSpot {
    const { parent } = cutPath(drop.target.path);

    return { parent, before: keyAfter(without(drop, parent), drop.target.path) };
}

function spotInside<N extends PathNode<N>>({ target }: TreeDrop<N>): TreeSpot | null {
    return target.children === undefined ? null : { parent: target.path, before: null };
}

/**
 * A reparent names a level above the row it was dropped on, so the node lands beside whichever
 * ancestor of that row sits at it. Climbing the path is the whole of it: a level is a segment.
 */
function spotBesideAncestor<N extends PathNode<N>>(
    drop: TreeDrop<N>,
    { currentLevel, desiredLevel }: InstructionOf<'reparent'>,
): TreeSpot | null {
    const segments = drop.target.path.split('/');
    const ancestor = segments.slice(0, segments.length - (currentLevel - desiredLevel)).join('/');

    if (ancestor === '') {
        return null;
    }

    const { parent } = cutPath(ancestor);

    return { parent, before: keyAfter(without(drop, parent), ancestor) };
}

/** Where each reading of the hitbox leaves the nodes; a blocked one leaves them nowhere. */
const SPOT_OF_INSTRUCTION: {
    [T in Instruction['type']]: <N extends PathNode<N>>(
        drop: TreeDrop<N>,
        instruction: InstructionOf<T>,
    ) => TreeSpot | null;
} = {
    'reorder-above': spotAbove,
    'reorder-below': spotBelow,
    'make-child': spotInside,
    reparent: spotBesideAncestor,
    'instruction-blocked': () => null,
};

function spotFor<T extends Instruction['type'], N extends PathNode<N>>(
    type: T,
    drop: TreeDrop<N>,
    instruction: InstructionOf<T>,
): TreeSpot | null {
    return SPOT_OF_INSTRUCTION[type](drop, instruction);
}

/**
 * Where a drop leaves the nodes the pointer was carrying, all of them in one spot. The hitbox
 * says what the gesture meant over the row underneath —above it, below it, inside it, or out at
 * some level above— and this turns that into a folder and the sibling to land above. A spot
 * inside any folder being carried, or one the tree does not allow, takes none of them.
 */
export function spotOfDrop<N extends PathNode<N>>(
    drop: TreeDrop<N>,
    instruction: Instruction,
): TreeSpot | null {
    const { dragged, allows = () => true } = drop;
    const spot = spotFor(instruction.type, drop, instruction);

    if (spot === null || dragged.some((node) => spotHolds(spot, node.path))) {
        return null;
    }

    return dragged.every((node) => allows(node, spot)) ? spot : null;
}
