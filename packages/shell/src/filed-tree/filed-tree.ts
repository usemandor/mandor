import { fireAndForget } from '../fire-and-forget.js';
import { pinsStore } from '../pins/pins-store.js';
import { createPinnedOrder } from '../tree/pinned-order.js';
import { filedWriter } from './filed-list.js';
import type { FiledNode } from './filed-node.js';
import { placeFiled } from './filed-place.js';
import type { FiledConfig, FiledTree } from './filed-tree-shape.js';

export function createFiledTree<N extends FiledNode<N>>(config: FiledConfig<N>): FiledTree<N> {
    const { area, store } = config;
    const pins = createPinnedOrder<N>(config.pinKey);
    const tree: FiledTree<N> = {
        ...config,
        pins,
        write: filedWriter(store, config.read),
        drawn: () => pins.drawn(store.getState().nodes, pinsStore.getState().drawn[area]),
        placeDrawn: (workspaceId, lines, spot) => {
            const moves = pins.moves(store.getState().nodes, pinsStore.getState().drawn[area], {
                dragged: lines,
                spot,
            });

            for (const move of moves) {
                fireAndForget(placeFiled(tree, workspaceId, move.dragged, move.spot));
            }
        },
        showLine: (workspaceId, path) => {
            const state = store.getState();
            const names = path.split('/');

            for (let depth = 1; depth < names.length; depth += 1) {
                state.fold(workspaceId, names.slice(0, depth).join('/'), false);
            }

            state.setSelected([path]);
        },
    };

    return tree;
}
