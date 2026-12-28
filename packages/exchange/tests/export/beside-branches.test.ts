import type { OutlineNode } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { besideBranches } from '../../src/export/lib/beside-branches.js';
import { exportChoiceNodes } from '../../src/export/lib/export-choice-nodes.js';

const WORDS = {
    connections: 'Connections',
    docs: 'Docs',
    environments: 'Environments',
    servers: 'Servers',
};

function node(kind: OutlineNode['kind'], reason?: OutlineNode['reason']): OutlineNode {
    return { children: [], id: `${kind}/1`, kind, label: kind, reason };
}

function offered(nodes: OutlineNode[], scope: 'collection' | 'workspace' = 'collection') {
    return besideBranches(nodes, scope, WORDS, (each) =>
        exportChoiceNodes(each, {}, (loss) => `says ${loss}`),
    );
}

const EVERY_SORT = [
    node('connection'),
    node('graphql'),
    node('socketio'),
    node('environment'),
    node('collection'),
    node('doc'),
    node('docFolder'),
];

function shape(scope: 'collection' | 'workspace'): unknown[] {
    return offered(EVERY_SORT, scope).map(({ children, icon, label }) => [
        label,
        icon,
        children.map(({ id }) => id),
    ]);
}

describe('what stands beside the collections', () => {
    it('is the servers and the docs when a collection takes them along', () => {
        expect(shape('collection')).toEqual([
            ['Servers', 'connection', ['connection/1', 'graphql/1', 'socketio/1', 'environment/1']],
            ['Docs', 'doc', ['doc/1', 'docFolder/1']],
        ]);
    });

    it('is the environments, the connections and the docs of a whole workspace', () => {
        expect(shape('workspace')).toEqual([
            ['Environments', 'environment', ['environment/1']],
            ['Connections', 'connection', ['connection/1', 'graphql/1', 'socketio/1']],
            ['Docs', 'doc', ['doc/1', 'docFolder/1']],
        ]);
    });

    it('wears the glyph of a doc on the docs branch, though a folder comes first', () => {
        const [docs] = offered([node('docFolder'), node('doc')]);

        expect(docs?.icon).toBe('doc');
    });

    it('wears no mark of a protocol on the branch of the connections', () => {
        const [servers] = offered([node('socketio'), node('environment')]);

        expect([servers?.icon, servers?.transport]).toEqual(['connection', undefined]);
    });

    it('starts folded', () => {
        expect(offered(EVERY_SORT).map(({ open }) => open)).toEqual([undefined, undefined]);
    });

    it('has no branch for what the workspace does not hold', () => {
        expect(offered([node('collection')])).toEqual([]);
    });

    it('bars a branch with nothing to pick, and leaves the why to what it holds', () => {
        const [barred] = offered([node('environment', 'noServerAddress')]);
        const [open] = offered([node('environment', 'noServerAddress'), node('connection')]);

        expect(barred?.reason).toBe('');
        expect(barred?.children[0]?.reason).toBe('says noServerAddress');
        expect(open?.reason).toBeUndefined();
    });
});
