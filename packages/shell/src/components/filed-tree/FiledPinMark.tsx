import type { FiledTree } from '../../filed-tree/filed-tree-shape.js';
import { PinMark } from '../pins/PinMark.js';

type FiledPinMarkProps<N> = { tree: FiledTree<N>; node: N };

/** The pin of a line of a tree, on the ones that can be pinned. */
export function FiledPinMark<N>({ tree, node }: FiledPinMarkProps<N>) {
    const pinKey = tree.pinKey(node);

    if (pinKey === null) {
        return null;
    }

    return <PinMark area={tree.area} pinKey={pinKey} />;
}
