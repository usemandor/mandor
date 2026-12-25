import type { OutlineNode } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { startsOutIds } from '../../src/export/lib/marked-at-first.js';

function node(kind: OutlineNode['kind'], id: string, rest: Partial<OutlineNode> = {}): OutlineNode {
    return { children: [], id, kind, label: id, ...rest };
}

const OUTLINE: OutlineNode[] = [
    node('connection', 'connection/a', { children: [node('message', 'connection/a/message/0')] }),
    node('environment', 'environment/b'),
    node('collection', 'collection/0', { children: [node('request', 'collection/0/item/0')] }),
    node('doc', 'doc/d.md'),
];

describe('what an export opens with unmarked', () => {
    it('is the connections, with all they hold, and the docs when a collection was asked for', () => {
        expect([...startsOutIds(OUTLINE, 'collection')]).toEqual([
            'connection/a',
            'connection/a/message/0',
            'doc/d.md',
        ]);
    });

    it('is nothing when the workspace is what was asked for', () => {
        expect([...startsOutIds(OUTLINE, 'workspace')]).toEqual([]);
    });
});
