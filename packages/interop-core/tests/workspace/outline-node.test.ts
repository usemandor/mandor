import { describe, expect, it } from 'vitest';

import { barredFor, nodeOf, type OutlineNode } from '../../src/workspace/outline-node.js';

const BASE = { id: 'c0', kind: 'folder', label: 'Pedidos' } as const;

function leaf(reason?: OutlineNode['reason']): OutlineNode {
    return {
        id: 'x',
        kind: 'message',
        label: 'x',
        children: [],
        ...(reason === undefined ? {} : { reason }),
    };
}

describe('a node of the outline', () => {
    it('is written when its kind is not left out and nothing hangs from it', () => {
        expect(nodeOf({ ...BASE, kind: 'message' }, [], { graphql: 'noGraphqlSockets' })).toEqual({
            ...BASE,
            kind: 'message',
            children: [],
        });
    });

    it('is left out for the reason its kind is left out', () => {
        expect(nodeOf({ ...BASE, kind: 'graphql' }, [], { graphql: 'noGraphqlSockets' })).toEqual({
            ...BASE,
            kind: 'graphql',
            children: [],
            reason: 'noGraphqlSockets',
        });
    });

    it('is left out without a word when everything that hangs from it is', () => {
        const children = [leaf('noGraphqlSockets'), leaf('noSocketio')];

        expect(nodeOf(BASE, children, {})).toMatchObject({ reason: '' });
    });

    it('is written while one thing under it is', () => {
        const node = nodeOf(BASE, [leaf('noGraphqlSockets'), leaf()], {});

        expect(node).not.toHaveProperty('reason');
    });
});

describe('a node barred for a reason of its own', () => {
    it('takes the reason, unless it has none or its kind is out already', () => {
        expect(barredFor(leaf(), 'noServerAddress')).toEqual(leaf('noServerAddress'));
        expect(barredFor(leaf(), undefined)).toEqual(leaf());
        expect(barredFor(leaf('noConnections'), 'noServerAddress')).toEqual(leaf('noConnections'));
    });
});
