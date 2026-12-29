import { describe, expect, it } from 'vitest';

import { cssOf } from './theme-values.js';

/** The body of the rule written for exactly this selector, or nothing when there is none. */
function ruleFor(css: string, selector: string): string {
    const at = css.indexOf(`${selector} {`);
    const open = css.indexOf('{', at);
    const close = css.indexOf('}', open);

    return at === -1 ? '' : css.slice(open + 1, close);
}

/** One declaration of a rule, spaces folded, so a value the formatter broke over lines reads as one. */
function valueOf(rule: string, property: string): string {
    const value = new RegExp(`(?:^|[;\\s])${property}:([^;]+);`).exec(rule)?.[1] ?? '';

    return value.replaceAll(/\s+/g, ' ').replaceAll('( ', '(').replaceAll(' )', ')').trim();
}

/** Where what a level shows starts: the one measure the padding and the drop line share. */
const LEVEL_START =
    'calc(var(--mandor-pad-inline-panel) + (attr(data-level type(<number>), 1) - 1) * var(--mandor-indent-tree))';

/** The rows of the lateral that can be dropped on: the collections' and the docs'. */
const DROPPABLE = ":is([data-part='collection-row'], [data-part='filed-row'])";

/**
 * A row of the lateral lights from one edge to the other at every level, the way the explorer of
 * VS Code does: the depth is padding inside the row, never a margin around it.
 */
describe('a row of the lateral', () => {
    it('steps in with its level and keeps the whole width', async () => {
        const runtime = await cssOf('runtime.css');
        const rule = ruleFor(
            runtime,
            "[data-part='tree-row'][data-level],\n[data-part='list-row'][data-level]",
        );

        expect(valueOf(rule, 'padding-inline-start')).toBe(LEVEL_START);
        expect(rule).not.toMatch(/margin|border-radius/);
        expect(runtime).not.toContain(
            "[data-part='sidebar-content'] :is([data-part='tree-row'], [data-part='list-row'])[data-level]",
        );
    });

    it('spends one control inset before the first level', async () => {
        const rule = ruleFor(await cssOf('runtime.css'), "[data-part='sidebar-content']");

        expect(valueOf(rule, '--mandor-pad-inline-panel')).toBe('var(--mandor-pad-inline-control)');
    });

    it('never scrolls sideways', async () => {
        const rule = ruleFor(
            await cssOf('runtime.css'),
            "[data-part='sidebar-content'] [data-part='tree']",
        );

        expect(valueOf(rule, 'overflow-x')).toBe('hidden');
    });

    /** Gray, as every state of the lateral: a drop inside fills the row, one between is a line. */
    it('draws where a drop lands across the row', async () => {
        const runtime = await cssOf('runtime.css');
        const lines = ruleFor(
            runtime,
            `${DROPPABLE}[data-drop='above']::after,\n${DROPPABLE}[data-drop='below']::after`,
        );
        const inside = ruleFor(runtime, `${DROPPABLE}[data-drop='inside']::before`);

        expect(valueOf(lines, 'inset-inline')).toBe(`${LEVEL_START} 0`);
        expect(valueOf(inside, 'inset')).toBe('0');
        expect(valueOf(inside, 'border-radius')).toBe('');
        expect(valueOf(inside, 'background')).toBe('var(--surface-control-active)');
        expect(valueOf(lines, 'background')).toBe('var(--border-control)');
    });

    /** Gray both ways: the tree that holds the keyboard keeps the stronger one. */
    it('steps the selection back in a tree that does not hold the keyboard', async () => {
        const rule = ruleFor(
            await cssOf('focus.css'),
            "[data-part='sidebar-content']\n    [data-part='tree']:not(:focus-within)\n    :is([data-part='tree-row'], [data-part='list-row'])[aria-selected='true']",
        );

        expect(valueOf(rule, 'background-color')).toBe('var(--surface-selected-rest)');
        expect(valueOf(rule, '--row-tint')).toBe('var(--surface-selected-rest)');
    });

    it('shows the guides under the pointer and keeps the one of the chosen folder', async () => {
        const runtime = await cssOf('runtime.css');
        const resting = ruleFor(runtime, "[data-part='tree-line'][data-level]::before");
        const under = ruleFor(
            runtime,
            "[data-part='tree']:hover [data-part='tree-line'][data-level]::before",
        );
        const active = ruleFor(runtime, "[data-part='tree-line'][data-guide]::after");

        expect(valueOf(resting, 'opacity')).toBe('0');
        expect(valueOf(under, 'opacity')).toBe('1');
        expect(valueOf(active, 'background')).toBe('var(--border-strong)');
    });
});
