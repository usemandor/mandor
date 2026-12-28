import { cutPath, siblingsIn, type PathNode } from './tree-paths.js';
import { keyAfter, type SpotRule, type TreeSpot } from './tree-spot.js';

/** The four moves a keyboard makes: within the siblings, into the folder over it, or out. */
export type KeyStep = 'up' | 'down' | 'in' | 'out';

/** One keypress on one row. */
export type TreeKeypress<N> = {
    nodes: readonly N[];
    path: string;
    step: KeyStep;
    allows?: SpotRule<N> | undefined;
};

type Walk<N> = { nodes: readonly N[]; siblings: readonly N[]; at: number; parent: string };

/** In is landing at the end of the folder right over the node. */
function spotIn<N extends PathNode<N>>({ siblings, at }: Walk<N>): TreeSpot | null {
    const over = siblings[at - 1];

    return over?.children === undefined ? null : { parent: over.path, before: null };
}

function spotUp<N extends PathNode<N>>({ siblings, at, parent }: Walk<N>): TreeSpot | null {
    const over = siblings[at - 1];

    return over === undefined ? null : { parent, before: cutPath(over.path).key };
}

/** Down is landing over the sibling after the next one, or at the end when there is none. */
function spotDown<N extends PathNode<N>>({ siblings, at, parent }: Walk<N>): TreeSpot | null {
    const under = siblings[at + 1];
    const beyond = siblings[at + 2];

    if (under === undefined) {
        return null;
    }

    return { parent, before: beyond === undefined ? null : cutPath(beyond.path).key };
}

/**
 * Out is landing right after the folder it was in, not at the end of the level above: a node
 * that steps out and steps back in has to find the same place it left.
 */
function spotOut<N extends PathNode<N>>({ nodes, parent }: Walk<N>): TreeSpot | null {
    if (parent === '') {
        return null;
    }

    const grand = cutPath(parent).parent;

    return { parent: grand, before: keyAfter(siblingsIn(nodes, grand), parent) };
}

/** Where each keypress takes the node. */
const SPOT_OF_STEP: Readonly<
    Record<KeyStep, <N extends PathNode<N>>(walk: Walk<N>) => TreeSpot | null>
> = {
    up: spotUp,
    down: spotDown,
    in: spotIn,
    out: spotOut,
};

/**
 * Where a node lands after one keypress. Nothing at all means the step had nowhere to go —the
 * first of its siblings has no room over it— and that is an answer, not a failure: the tree
 * stays as it was and no channel is called.
 */
export function spotOfKey<N extends PathNode<N>>({
    nodes,
    path,
    step,
    allows = () => true,
}: TreeKeypress<N>): TreeSpot | null {
    const { parent } = cutPath(path);
    const siblings = siblingsIn(nodes, parent);
    const at = siblings.findIndex((node) => node.path === path);
    const node = siblings[at];

    if (node === undefined) {
        return null;
    }

    const spot = SPOT_OF_STEP[step]({ nodes, siblings, at, parent });

    return spot !== null && allows(node, spot) ? spot : null;
}
