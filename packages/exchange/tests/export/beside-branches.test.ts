import type { OutlineNode } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { besideBranches } from '../../src/export/lib/beside-branches.js';
import { exportChoiceNodes } from '../../src/export/lib/export-choice-nodes.js';

function node(kind: OutlineNode['kind'], reason?: OutlineNode['reason']): OutlineNode {
    return { children: [], id: `${kind}/1`, kind, label: kind, reason };
}

function offered(nodes: OutlineNode[]) {
    return besideBranches(nodes, { docs: 'Docs', servers: 'Servers' }, (each) =>
        exportChoiceNodes(each, {}, (loss) => `says ${loss}`),
    );
}

describe('what a collection takes along of its workspace', () => {
    it('stands above the collection, the servers in one branch and the docs in another', () => {
        const branches = offered([
            node('connection'),
            node('graphql'),
            node('socketio'),
            node('environment'),
            node('collection'),
            node('doc'),
        ]);

        expect(
            branches.map(({ children, icon, label }) => [
                label,
                icon,
                children.map(({ id }) => id),
            ]),
        ).toEqual([
            ['Servers', 'connection', ['connection/1', 'graphql/1', 'socketio/1', 'environment/1']],
            ['Docs', 'doc', ['doc/1']],
            ['collection', 'collection', []],
        ]);
        expect(branches.map(({ open }) => open)).toEqual([true, true, true]);
    });

    it('wears no mark of a protocol on the branch of the servers', () => {
        const [servers] = offered([node('socketio'), node('environment')]);

        expect([servers?.icon, servers?.transport]).toEqual(['connection', undefined]);
    });

    it('has no branch for what the workspace does not hold', () => {
        expect(offered([node('collection')]).map(({ id }) => id)).toEqual(['collection/1']);
    });

    it('bars a branch with nothing to pick, and leaves the why to what it holds', () => {
        const [barred] = offered([node('environment', 'noServerAddress')]);
        const [open] = offered([node('environment', 'noServerAddress'), node('connection')]);

        expect(barred?.reason).toBe('');
        expect(barred?.children[0]?.reason).toBe('says noServerAddress');
        expect(open?.reason).toBeUndefined();
    });
});
