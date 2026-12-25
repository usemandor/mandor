import type { InteropScope, OutlineNode } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { pickableIds, type ChoiceNode } from '../../src/choice/lib/choice-state.js';
import { exportTree } from '../../src/export/lib/export-tree.js';

const WORDS = {
    connections: 'Connections',
    docs: 'Docs',
    environments: 'Environments',
    servers: 'Servers',
    settings: 'Settings',
};

function node(kind: OutlineNode['kind'], id: string, rest: Partial<OutlineNode> = {}): OutlineNode {
    return { children: [], id, kind, label: id, ...rest };
}

const COLLECTION = node('collection', 'collection/0', {
    children: [
        node('folder', 'collection/0/folder/0', {
            children: [node('request', 'collection/0/folder/0/item/0')],
        }),
    ],
    label: 'Orders',
});

const ENVIRONMENT = node('environment', 'environment/b');
const DOC = node('doc', 'doc/d.md');

const OUTLINE: OutlineNode[] = [ENVIRONMENT, node('settings', 'settings'), COLLECTION, DOC];

function offer(scope: InteropScope, outline = OUTLINE, name = 'Orders') {
    return exportTree(outline, { lossWords: (loss) => loss, name, scope, words: WORDS });
}

function lines({ children }: ChoiceNode): unknown[] {
    return children.map(({ label, open }) => [label, open === true]);
}

describe('the tree of an export', () => {
    it('is the collection on top, what it takes along folded and what it holds open', () => {
        const { top } = offer('collection', [ENVIRONMENT, COLLECTION, DOC]);

        expect([top.label, top.icon]).toEqual(['Orders', 'collection']);
        expect(lines(top)).toEqual([
            ['Servers', false],
            ['Docs', false],
            ['collection/0/folder/0', true],
        ]);
    });

    it('is the workspace on top with every branch folded and the settings on a line of their own', () => {
        const { top } = offer('workspace', OUTLINE, 'Shop');

        expect([top.label, top.icon, top.reason]).toEqual(['Shop', 'workspace', undefined]);
        expect(lines(top)).toEqual([
            ['Settings', false],
            ['Environments', false],
            ['Docs', false],
            ['Orders', false],
        ]);
    });

    it('keeps the id main gave to every node it offers', () => {
        const { ids, top } = offer('workspace');

        expect(pickableIds(top).map((key) => ids.get(key))).toEqual([
            'settings',
            'environment/b',
            'doc/d.md',
            'collection/0/folder/0/item/0',
        ]);
    });

    it('names what starts unmarked by its key', () => {
        const { ids, startsOut } = offer('collection');

        expect(startsOut.map((key) => ids.get(key))).toEqual(['doc/d.md']);
    });

    it('bars the top of an empty workspace and of an empty collection', () => {
        expect(offer('workspace', []).top.reason).toBe('');
        expect(offer('collection', [{ ...COLLECTION, children: [], reason: '' }]).top.reason).toBe(
            '',
        );
    });
});
