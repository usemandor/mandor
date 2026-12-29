import { fireAndForget } from '../fire-and-forget.js';
import { pinsStore } from '../pins/pins-store.js';
import { shellStore } from '../shell-store.js';
import {
    ancestorFolders,
    withFolders,
    withoutFolder,
    type OpenFolders,
} from '../sidebar/open-folders.js';
import { createPinnedOrder } from '../tree/pinned-order.js';
import { filedWriter } from './filed-list.js';
import type { FiledNode } from './filed-node.js';
import { placeFiled } from './filed-place.js';
import type { FiledConfig, FiledTree } from './filed-tree-shape.js';

export function createFiledTree<N extends FiledNode<N>>(config: FiledConfig<N>): FiledTree<N> {
    const { area, store } = config;
    const pins = createPinnedOrder<N>(config.pinKey);

    const changeOpen = (workspaceId: string, change: (open: OpenFolders) => OpenFolders): void => {
        shellStore.getState().changeOpenFolders(workspaceId, area, change);
    };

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
        fold: (workspaceId, path, folded) => {
            changeOpen(workspaceId, (open) =>
                folded ? withoutFolder(open, path) : withFolders(open, [path]),
            );
        },
        foldAll: (workspaceId) => {
            changeOpen(workspaceId, (open) => (open.length === 0 ? open : []));
        },
        showLine: (workspaceId, path) => {
            changeOpen(workspaceId, (open) => withFolders(open, ancestorFolders(path)));
            store.getState().setSelected([path]);
        },
    };

    return tree;
}
