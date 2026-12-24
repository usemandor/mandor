import type { OutlineNode } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { exportChoiceNodes } from '../../src/export/lib/export-choice-nodes.js';
import { markedAtFirst } from '../../src/export/lib/marked-at-first.js';

function node(kind: OutlineNode['kind'], id: string, rest: Partial<OutlineNode> = {}): OutlineNode {
    return { children: [], id, kind, label: id, ...rest };
}

const OUTLINE: OutlineNode[] = [
    node('connection', 'connection/a'),
    node('environment', 'environment/b'),
    node('environment', 'environment/c', { reason: 'noServerAddress' }),
    node('collection', 'collection/0', { children: [node('request', 'collection/0/item/0')] }),
    node('doc', 'doc/d.md'),
];

const OFFERED = exportChoiceNodes(OUTLINE, {}, (loss) => loss);

describe('what an export opens with marked', () => {
    it('is the collection and where it is served, and not the docs nor the connections', () => {
        expect([...markedAtFirst(OUTLINE, OFFERED, 'collection')]).toEqual([
            'environment/b',
            'collection/0/item/0',
        ]);
    });

    it('is everything that can leave when the workspace is what was asked for', () => {
        expect([...markedAtFirst(OUTLINE, OFFERED, 'workspace')]).toEqual([
            'connection/a',
            'environment/b',
            'collection/0/item/0',
            'doc/d.md',
        ]);
    });
});
