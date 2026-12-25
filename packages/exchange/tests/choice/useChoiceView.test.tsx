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

    it('says nothing goes by a name', () => {
        const { result } = mountView();

        act(() => {
            result.current.setNeedle('zzz');
        });

        expect(result.current.empty).toBe(true);
    });

    it('folds what a filter leaves without touching the folds of the whole tree', () => {
        const { result } = mountView(WIDER);

        act(() => {
            result.current.setNeedle('health');
        });

        expect([ids(result.current), result.current.allFolded]).toEqual([
            ['top', 'shop', 'health'],
            false,
        ]);

        act(() => {
            result.current.foldAll();
        });

        expect([ids(result.current), result.current.allFolded]).toEqual([['top', 'shop'], true]);

        act(() => {
            result.current.fold('node:shop', true);
        });

        expect(ids(result.current)).toEqual(['top', 'shop', 'health']);

        act(() => {
            result.current.setNeedle('');
        });

        expect(ids(result.current)).toEqual(['top', 'shop', 'billing']);
    });

    it('opens every match again when something else is typed', () => {
        const { result } = mountView(WIDER);

        act(() => {
            result.current.setNeedle('h');
        });
        act(() => {
            result.current.fold('node:shop', false);
        });
        act(() => {
            result.current.setNeedle('he');
        });

        expect(ids(result.current)).toEqual(['top', 'shop', 'health']);
    });
});
