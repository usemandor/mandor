import { describe, expect, it } from 'vitest';

import type { CollectionItemNode, CollectionNode } from '@mandor/schema';

import { keptBy, runTargets, underTarget } from '../../src/collection/run-targets.js';

function item(path: string, name: string, itemKind = 'request'): CollectionItemNode {
    return { kind: 'item', path, name, itemKind, tags: [] };
}

const TREE: CollectionNode[] = [
    {
        kind: 'collection',
        path: 'orders',
        name: 'Orders',
        children: [
            item('orders/create', 'Create'),
            {
                kind: 'folder',
                path: 'orders/admin',
                name: 'Admin',
                children: [
                    item('orders/admin/purge', 'Purge'),
                    item('orders/admin/notes', 'Notes', 'note'),
                ],
            },
        ],
    },
    {
        kind: 'collection',
        path: 'orders-old',
        name: 'Old orders',
        children: [item('orders-old/list', 'List')],
    },
];

describe('the requests a run is pointed at', () => {
    it('are those under the target, in the order of the tree, with the names above them', () => {
        expect(runTargets(TREE, 'orders')).toEqual({
            found: true,
            targets: [
                { id: 'orders/create', name: 'Create', trail: ['Orders', 'Create'], method: null },
                {
                    id: 'orders/admin/purge',
                    name: 'Purge',
                    trail: ['Orders', 'Admin', 'Purge'],
                    method: null,
                },
            ],
        });
    });

    it('are every request of the workspace when the workspace is the target', () => {
        const whole = runTargets(TREE, '');
        const collections = TREE.flatMap(({ path }) => runTargets(TREE, path).targets);

        expect(whole.found).toBe(true);
        expect(whole.targets).toEqual(collections);
        expect(runTargets([], '')).toEqual({ found: true, targets: [] });
    });

    it('are the target itself when it is a request', () => {
        expect(runTargets(TREE, 'orders/admin/purge').targets.map(({ id }) => id)).toEqual([
            'orders/admin/purge',
        ]);
    });

    it('are GraphQL requests too, with the mark they wear in the tree', () => {
        const mixed: CollectionNode[] = [
            {
                kind: 'collection',
                path: 'saga',
                name: 'Saga',
                children: [
                    item('saga/login', 'Login'),
                    { ...item('saga/hero', 'Hero', 'graphql'), mark: 'GQL' },
                ],
            },
        ];

        expect(runTargets(mixed, 'saga').targets).toEqual([
            { id: 'saga/login', name: 'Login', trail: ['Saga', 'Login'], method: null },
            { id: 'saga/hero', name: 'Hero', trail: ['Saga', 'Hero'], method: 'GQL' },
        ]);
    });

    it('are none, though found, under a target that holds no request', () => {
        expect(runTargets(TREE, 'orders/admin/notes')).toEqual({ found: true, targets: [] });
    });

    it('are none, and the target not found, when the tree does not hold it', () => {
        expect(runTargets(TREE, 'orders/gone')).toEqual({ found: false, targets: [] });
    });
});

describe('the requests a run keeps by their tags', () => {
    const tagged: CollectionNode[] = [
        {
            kind: 'collection',
            path: 'set',
            name: 'Set',
            children: [
                { ...item('set/a', 'A'), mark: 'POST', tags: ['smoke'] },
                { ...item('set/b', 'B'), tags: ['smoke', 'slow'] },
                item('set/c', 'C'),
            ],
        },
    ];

    function kept(include: string[], exclude: string[]): string[] {
        return runTargets(tagged, 'set', { include, exclude }).targets.map(({ id }) => id);
    }

    it('are those with a tag asked for, and none with a tag excluded', () => {
        expect(kept([], [])).toEqual(['set/a', 'set/b', 'set/c']);
        expect(kept(['smoke'], [])).toEqual(['set/a', 'set/b']);
        expect(kept(['smoke'], ['slow'])).toEqual(['set/a']);
        expect(kept([], ['smoke'])).toEqual(['set/c']);
    });

    it('carry the method the item wears', () => {
        expect(runTargets(tagged, 'set/a').targets).toEqual([
            { id: 'set/a', name: 'A', trail: ['Set', 'A'], method: 'POST' },
        ]);
    });
});

describe('a path under a target', () => {
    it('is the target or below it, never a sibling that starts the same', () => {
        expect(underTarget('orders', 'orders')).toBe(true);
        expect(underTarget('orders/list', 'orders')).toBe(true);
        expect(underTarget('orders-old/list', 'orders')).toBe(false);
    });
});

describe('a request the tags keep', () => {
    it('is kept when no tag is asked, or when it wears one of the asked', () => {
        expect(keptBy({ include: [], exclude: [] }, [])).toBe(true);
        expect(keptBy({ include: ['smoke', 'fast'], exclude: [] }, ['fast'])).toBe(true);
        expect(keptBy({ include: ['smoke'], exclude: [] }, ['slow'])).toBe(false);
    });

    it('is left out when it wears a tag that is excluded, even one that is asked', () => {
        expect(keptBy({ include: ['smoke'], exclude: ['slow'] }, ['smoke', 'slow'])).toBe(false);
        expect(keptBy({ include: [], exclude: ['slow'] }, ['smoke'])).toBe(true);
    });
});
