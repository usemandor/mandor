import { describe, expect, it } from 'vitest';

import { createPinnedOrder } from '../../src/tree/pinned-order.js';

type Node = { path: string; children?: Node[] | undefined };

const NODES: Node[] = [{ path: 'a' }, { path: 'b' }, { path: 'copy' }];

const ORDER = createPinnedOrder<Node>((node) => (node.path === 'copy' ? null : node.path));

describe('the pinned order of a tree', () => {
    it('draws what is pinned on top and answers the same list until something changes', () => {
        const pinned = ['b', 'copy'];
        const drawn = ORDER.drawn(NODES, pinned);

        expect(drawn.map((node) => node.path)).toEqual(['b', 'a', 'copy']);
        expect(ORDER.drawn(NODES, pinned)).toBe(drawn);
        expect(ORDER.drawn([...NODES], pinned)).not.toBe(drawn);
    });

    it('is the tree itself with nothing pinned', () => {
        expect(ORDER.drawn(NODES, [])).toBe(NODES);
    });

    it('writes a move among the pins of the one who asks', () => {
        const moves = ORDER.moves(NODES, ['b'], {
            dragged: [{ path: 'a' }],
            spot: { parent: '', before: 'b' },
        });

        expect(moves).toEqual([]);
    });
});
