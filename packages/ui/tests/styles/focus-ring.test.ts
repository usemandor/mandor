import { describe, expect, it } from 'vitest';

import { cssOf } from './theme-values.js';

/**
 * Teal over teal is no ring: a fill that owns the accent cannot take it back as its ring.
 * focus.css routes the frames of filled controls to the colour their own label wears — the
 * pair the theme already guarantees against that fill — and an invalid field keeps its error
 * line under focus, so the signal never blinks out mid-typing.
 */
describe('the ring over filled frames', () => {
    it('routes filled frames to the colour of their own label', async () => {
        const css = await cssOf('focus.css');

        for (const selector of [
            "[data-focus-frame][data-variant='primary']:focus-visible",
            "[data-focus-frame][data-variant='danger']:focus-visible",
            "[data-part='switch'][data-state='checked']:focus-visible",
            "[data-part='checkbox'][data-state='checked']:focus-visible",
            "[data-part='checkbox'][data-state='indeterminate']:focus-visible",
        ]) {
            expect(css, selector).toContain(selector);
        }

        expect(css).toContain('var(--text-on-solid-accent)');
        expect(css).toContain('var(--text-on-solid-danger)');
        expect(css).toContain('[aria-invalid');
    });
});

/**
 * A row, a line of a card or of the console, a notice and a section tab are reached by the
 * keyboard the way a click reaches them: the one the focus rests on wears the grey of the selected
 * line, and none of them draws a line.
 */
describe('the focus of rows and tabs', () => {
    it('lays the grey of the selection over them instead of a line', async () => {
        const css = await cssOf('focus.css');
        const rule = /:is\(([^)]*\)[^)]*)\):focus-visible\s*\{([^}]*)\}/.exec(css);

        expect(rule?.[2]).toContain('background-color: var(--surface-selected)');

        for (const part of [
            'list-row',
            'card-link',
            'console-entry-line',
            'console-section-title',
            'tree-row',
            'notice',
            'tabs-trigger',
        ]) {
            expect(rule?.[1], part).toContain(`[data-part='${part}']`);
        }
    });
});

/**
 * Closing a menu with the pointer hands the focus back to the button that opened it, and the
 * browser would draw it there. The sheet lets go of the border of a control while the pointer is
 * in use, and never of the one of a field: what is typed goes there.
 */
describe('the line while the pointer is in use', () => {
    it('goes back to what the control wears at rest, and only on what is pressed', async () => {
        const css = await cssOf('focus.css');
        const rule =
            /((?::where\(:root\[data-pointing\]\)[^{]*))\{\s*border-color: revert-layer;/.exec(css);

        expect(rule?.[1]?.split(',\n')).toEqual([
            expect.stringContaining(":is(button, [role='option'])[data-focus-frame]:focus-visible"),
            expect.stringContaining(
                "[data-focus-frame]:has(:is(button, [role='option']):focus-visible)",
            ),
        ]);
    });

    /** Every rule before it weighs the same or less: the last one is the one that holds. */
    it('is the last word of the sheet', async () => {
        const css = await cssOf('focus.css');

        expect(css.trimEnd().endsWith('border-color: revert-layer;\n}')).toBe(true);
    });
});
