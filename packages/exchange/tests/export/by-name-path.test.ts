import { describe, expect, it } from 'vitest';

import type { ChoiceNode } from '../../src/choice/lib/choice-state.js';
import { byNamePath } from '../../src/export/lib/by-name-path.js';

function node(id: string, label: string, children: ChoiceNode[] = []): ChoiceNode {
    return { children, icon: null, id, label };
}

function idsOf(top: ChoiceNode): string[] {
    return [top.id, ...top.children.flatMap(idsOf)];
}

describe('a tree known by the names that lead to each node', () => {
    it('gives the same key to a node whatever number main gave it', () => {
        const before = byNamePath(
            node('', 'Shop', [node('item/0', 'pay'), node('item/1', 'ship')]),
        );
        const after = byNamePath(node('', 'Shop', [node('item/0', 'ship'), node('item/1', 'pay')]));

        expect(before.top.children[0]?.id).toBe(after.top.children[1]?.id);
        expect(after.ids.get(after.top.children[1]?.id ?? '')).toBe('item/1');
    });

    it('tells two of one name apart by their order', () => {
        const { ids, top } = byNamePath(
            node('', 'Shop', [node('folder/0', 'auth'), node('folder/1', 'auth')]),
        );
        const [first, second] = top.children;

        expect(first?.id).not.toBe(second?.id);
        expect([ids.get(first?.id ?? ''), ids.get(second?.id ?? '')]).toEqual([
            'folder/0',
            'folder/1',
        ]);
    });

    it('knows a line the window names by its id, whatever else goes by that name', () => {
        const branch = node('beside/docs', 'Docs', [node('doc/a', 'guide')]);
        const folder = node('folder/0', 'Docs', [node('item/0', 'guide')]);
        const said = new Set(['beside/docs']);
        const alone = byNamePath(node('', 'Shop', [folder]), said);
        const both = byNamePath(node('', 'Shop', [branch, folder]), said);

        expect(alone.top.children[0]?.id).toBe(both.top.children[1]?.id);
        expect(new Set(idsOf(both.top)).size).toBe(5);
    });

    it('does not take a name with a slash for a way down', () => {
        const { top } = byNamePath(
            node('', 'Shop', [node('a', 'x"0/"y'), node('b', 'x', [node('c', 'y')])]),
        );

        expect(new Set(idsOf(top)).size).toBe(4);
    });
});
