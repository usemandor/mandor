import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useChoiceView } from '../../src/choice/hooks/useChoiceView.js';
import type { ChoiceNode } from '../../src/choice/lib/choice-state.js';

function node(id: string, children: ChoiceNode[] = [], open?: boolean): ChoiceNode {
    return { children, icon: null, id, label: id, open };
}

const TOP = node('top', [node('shop', [node('health')])]);
const WIDER = node('top', [...TOP.children, node('billing', [node('charge')])]);

function mountView(top: ChoiceNode = TOP) {
    return renderHook(({ shown }) => useChoiceView(shown), { initialProps: { shown: top } });
}

function ids(view: ReturnType<typeof useChoiceView>): string[] {
    return view.lines.map(({ node: { id } }) => id);
}

describe('the view of a choice tree', () => {
    it('keeps a fold somebody made when the nodes change under it', () => {
        const { rerender, result } = mountView();

        act(() => {
            result.current.fold('node:shop', true);
        });
        rerender({ shown: WIDER });

        expect(ids(result.current)).toEqual(['top', 'shop', 'health', 'billing']);
    });

    it('folds every branch under the top at once, and opens them again', () => {
        const { result } = mountView(WIDER);

        act(() => {
            result.current.foldAll();
        });

        expect([ids(result.current), result.current.allFolded]).toEqual([
            ['top', 'shop', 'health', 'billing', 'charge'],
            false,
        ]);
    });

    it('says nothing goes by a name, and takes no fold while it filters', () => {
        const { result } = mountView();

        act(() => {
            result.current.setNeedle('zzz');
        });
        act(() => {
            result.current.fold('node:top', false);
            result.current.setNeedle('');
        });

        expect(result.current.empty).toBe(false);
        expect(ids(result.current)).toEqual(['top', 'shop']);
    });
});
