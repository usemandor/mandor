import { describe, expect, it } from 'vitest';

import { movesAmongPins } from '../../src/tree/moves-among-pins.js';
import type { TreeSpot } from '../../src/tree/tree-spot.js';

type Node = { path: string; children?: Node[] | undefined };

/** As the disk has it; `p` and `q` are pinned, so it is drawn p q a b c. */
const LEVEL: Node[] = ['a', 'p', 'b', 'q', 'c'].map((path) => ({ path }));
const PINNED = new Set(['p', 'q', 'f/x', 'only', 'r']);

function moves(carried: string[], spot: TreeSpot, nodes: Node[] = LEVEL): unknown[] {
    const dragged = carried.map((path) => ({ path }));

    return movesAmongPins({ nodes, dragged, spot, isPinned: (node) => PINNED.has(node.path) }).map(
        (move) => [move.dragged.map((node) => node.path), move.spot.parent, move.spot.before],
    );
}

function top(before: string | null): TreeSpot {
    return { parent: '', before };
}

describe('moving on a tree with pins', () => {
    it('leaves a level with no pin as it was asked', () => {
        const nodes = [{ path: 'a' }, { path: 'b' }];

        expect(moves(['b'], top('a'), nodes)).toEqual([[['b'], '', 'a']]);
    });

    it('reorders what is pinned among the pins', () => {
        expect(moves(['q'], top('p'))).toEqual([[['q'], '', 'p']]);
    });

    it('lands at the end of the pins right after the last of them on disk', () => {
        // Drawn: p q a b c. Below q; on disk that is over c.
        expect(moves(['p'], top('a'))).toEqual([[['p'], '', 'c']]);
    });

    it('reorders the rest among themselves', () => {
        expect(moves(['c'], top('a'))).toEqual([[['c'], '', 'a']]);
        expect(moves(['a'], top(null))).toEqual([[['a'], '', null]]);
    });

    it('takes what is dropped on the other group to the closest gap of its own', () => {
        expect(moves(['c'], top('p'))).toEqual([[['c'], '', 'a']]);
        expect(moves(['p'], top(null))).toEqual([[['p'], '', 'c']]);
    });

    it('writes nothing when the closest gap is where it already stands', () => {
        expect(moves(['a'], top('p'))).toEqual([]);
        expect(moves(['q'], top(null))).toEqual([]);
        expect(moves(['only'], top(null), [{ path: 'only' }, { path: 'a' }])).toEqual([]);
    });

    it('moves a mixed pick as two groups', () => {
        // `p` ends after `q`, which closes the level once `c` is lifted to move on its own.
        expect(moves(['p', 'c'], top('b'))).toEqual([
            [['p'], '', null],
            [['c'], '', 'b'],
        ]);
    });

    it('keeps each group on its side in the folder a node is carried into', () => {
        const nodes = [
            { path: 'r' },
            { path: 'f', children: [{ path: 'f/y' }, { path: 'f/x' }] },
            { path: 'z' },
        ];
        const inside = { parent: 'f', before: null };

        expect(moves(['z'], inside, nodes)).toEqual([[['z'], 'f', null]]);
        expect(moves(['r'], inside, nodes)).toEqual([[['r'], 'f', null]]);
        expect(moves(['z'], { parent: 'f', before: 'x' }, nodes)).toEqual([[['z'], 'f', 'y']]);
    });

    it('keeps the spot it was given where no other pin says where the pins end', () => {
        const nodes = [{ path: 'r' }, { path: 'f', children: [{ path: 'f/y' }] }];

        expect(moves(['r'], { parent: 'f', before: null }, nodes)).toEqual([[['r'], 'f', null]]);
    });
});
