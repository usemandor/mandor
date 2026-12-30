import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SplitHalf } from '../../../src/components/split/SplitHalf.js';
import { SplitPane } from '../../../src/components/split/SplitPane.js';

const runtimeCss = readFileSync(
    join(import.meta.dirname, '../../../src/styles/runtime.css'),
    'utf8',
);

function ruleOf(selector: string): string {
    const index = runtimeCss.indexOf(selector);

    expect(index, `runtime.css declares ${selector}`).toBeGreaterThanOrEqual(0);

    return runtimeCss.slice(index, runtimeCss.indexOf('}', index));
}

describe('the split pane grid', () => {
    /**
     * The overflow the surface audit found was arithmetic, not styling: a percentage track,
     * plus a fixed handle track, plus the remainder, added up to more than the whole pane.
     * The template only adds up to 100% when the handle owns no track at all.
     */
    it('reparts exactly the whole pane: a share for the first half, the rest for the second', () => {
        const rule = ruleOf("[data-part='split-pane'] {");
        const columns = /grid-template-columns: ([^;]+);/.exec(rule)?.[1] ?? '';

        expect(columns).toBe('var(--mandor-split-first) minmax(0, 1fr)');
        expect(rule).toMatch(/--mandor-split-first: calc\(\s*attr\(data-position/);
    });

    /** Taken from the second half alone, two cards at 50 % measured 382 and 374 pixels. */
    it('takes what parts the halves from both of them alike', () => {
        const rule = ruleOf("[data-part='split-pane'] {");

        expect(rule).toContain('--mandor-split-gap: 0px');
        expect(rule).toMatch(/--mandor-split-first: [^;]+ - var\(--mandor-split-gap\) \/ 2\s*\)/);
    });

    it('lays the handle over the boundary instead of giving it a track of its own', () => {
        const rule = ruleOf("[data-part='split-handle'] {");

        expect(rule).toContain('position: absolute');
    });

    it('keeps the same shape when the halves stack, with no fixed track either', () => {
        const rule = ruleOf("[data-part='split-pane'][data-direction='column'] {");

        expect(rule).toContain('grid-template-rows: var(--mandor-split-first) minmax(0, 1fr)');
        expect(rule).not.toMatch(/grid-template-(rows|columns):[^;]*\d+px/);
    });

    /** Stated after the stacked shape, so a closed pane wins over it in either direction. */
    it('gives the whole pane to one track while the second half is closed', () => {
        const rule = ruleOf("[data-part='split-pane'][data-collapsed] {");

        expect(rule).toContain('grid-template-columns: minmax(0, 1fr)');
        expect(rule).toContain('grid-template-rows: minmax(0, 1fr)');
        expect(runtimeCss.indexOf(rule)).toBeGreaterThan(
            runtimeCss.indexOf("[data-part='split-pane'][data-direction='column'] {"),
        );
    });

    it('mounts both halves and the handle inside one pane', () => {
        render(
            <SplitPane value={40} onValueChange={vi.fn()} label="Resize panels">
                <SplitHalf>first half</SplitHalf>
                <SplitHalf>second half</SplitHalf>
            </SplitPane>,
        );

        expect(screen.getByText('first half')).toBeDefined();
        expect(screen.getByText('second half')).toBeDefined();
        expect(screen.getByRole('separator', { name: 'Resize panels' })).toBeDefined();
    });

    /** A second half that is closed leaves no line to drag: there is nothing to share the pane with. */
    it('draws the first half alone and no handle while the second is closed', () => {
        render(
            <SplitPane collapsed value={40} onValueChange={vi.fn()} label="Resize panels">
                <SplitHalf>first half</SplitHalf>
            </SplitPane>,
        );

        expect(screen.getByText('first half')).toBeDefined();
        expect(screen.queryByRole('separator')).toBeNull();
    });

    /**
     * The grid reads the position from the pane, the line from the handle; attr() never reaches
     * the parent, so a handle without the attribute sits on the 50% fallback while the halves
     * move away from under it.
     */
    it('hands the handle the same position the grid track reads', () => {
        render(
            <SplitPane value={40} onValueChange={vi.fn()} label="Resize panels">
                <SplitHalf>first half</SplitHalf>
                <SplitHalf>second half</SplitHalf>
            </SplitPane>,
        );

        expect(screen.getByRole('separator').getAttribute('data-position')).toBe('40%');
    });

    it('hands the handle the clamped position, the one the track really takes', () => {
        render(
            <SplitPane value={90} onValueChange={vi.fn()} label="Resize panels">
                <SplitHalf>first half</SplitHalf>
                <SplitHalf>second half</SplitHalf>
            </SplitPane>,
        );

        expect(screen.getByRole('separator').getAttribute('data-position')).toBe('70%');
    });

    /**
     * Two cards on the frame stand apart by its gutter, and the handle lives in that gutter. A
     * split inside one card has no gutter to give: its halves meet, as they always did.
     */
    /**
     * The first half stays first in the tree whichever edge it leads from, so what it holds is
     * never mounted again: the edge is paint, and the grid does the rest.
     */
    it('leads from the start unless it is told otherwise, and says so only at the end', () => {
        render(
            <SplitPane value={40} onValueChange={vi.fn()} label="Resize panels">
                <SplitHalf>first half</SplitHalf>
                <SplitHalf>second half</SplitHalf>
            </SplitPane>,
        );

        expect(screen.getByRole('separator').parentElement).not.toHaveAttribute('data-lead');
    });

    it('marks the pane when its first half leads from the end, and keeps the tree as it was', () => {
        render(
            <SplitPane lead="end" value={40} onValueChange={vi.fn()} label="Resize panels">
                <SplitHalf>first half</SplitHalf>
                <SplitHalf>second half</SplitHalf>
            </SplitPane>,
        );

        const pane = screen.getByRole('separator').parentElement;

        expect(pane).toHaveAttribute('data-lead', 'end');
        expect(pane?.firstElementChild).toHaveTextContent('first half');
    });

    it('ignores the lead while the halves stack: the first one is always on top', () => {
        render(
            <SplitPane
                direction="column"
                lead="end"
                value={40}
                onValueChange={vi.fn()}
                label="Resize panels"
            >
                <SplitHalf>first half</SplitHalf>
                <SplitHalf>second half</SplitHalf>
            </SplitPane>,
        );

        expect(screen.getByRole('separator').parentElement).not.toHaveAttribute('data-lead');
    });

    it('gives the share to the last track and draws the first half there', () => {
        const shape = ruleOf("[data-part='split-pane'][data-lead='end'] {");

        expect(shape).toContain('grid-template-columns: minmax(0, 1fr) var(--mandor-split-first)');
        expect(ruleOf("[data-part='split-pane'][data-lead='end'] > :first-child {")).toContain(
            'order: 2',
        );
        expect(ruleOf("[data-lead='end'] > [data-part='split-handle'] {")).toContain(
            '100% - attr(data-position',
        );
        expect(runtimeCss.indexOf(shape)).toBeLessThan(
            runtimeCss.indexOf("[data-part='split-pane'][data-collapsed] {"),
        );
    });

    it('opens no gap between its halves unless it is told to', () => {
        render(
            <SplitPane value={40} onValueChange={vi.fn()} label="Resize panels">
                <SplitHalf>first half</SplitHalf>
                <SplitHalf>second half</SplitHalf>
            </SplitPane>,
        );

        expect(screen.getByRole('separator').parentElement).toHaveAttribute('data-gap', 'none');
        expect(runtimeCss).not.toContain("[data-gap='none']");
    });

    it('opens the gutter of the frame between two cards and lays the handle in it', () => {
        render(
            <SplitPane gap="gutter" value={40} onValueChange={vi.fn()} label="Resize panels">
                <SplitHalf>first half</SplitHalf>
                <SplitHalf>second half</SplitHalf>
            </SplitPane>,
        );

        expect(screen.getByRole('separator').parentElement).toHaveAttribute('data-gap', 'gutter');
        const shape = ruleOf("[data-part='split-pane'][data-gap='gutter'] {");

        expect(shape).toContain('--mandor-split-gap: var(--mandor-gap-gutter)');
        expect(shape).toContain('gap: var(--mandor-split-gap)');
        expect(ruleOf("[data-gap='gutter'] > [data-part='split-handle'] {")).toContain(
            'attr(data-position type(<percentage>), 50%) - 2px',
        );
    });
});

describe('a divider that asks to be seen', () => {
    it('carries a grip at rest only when the pane asks for it', () => {
        render(
            <SplitPane grip value={40} onValueChange={vi.fn()} label="Resize panels">
                <SplitHalf>first half</SplitHalf>
                <SplitHalf>second half</SplitHalf>
            </SplitPane>,
        );

        expect(screen.getByRole('separator').parentElement).toHaveAttribute('data-grip');
        expect(ruleOf("[data-grip][data-gap='gutter'] > [data-part='split-handle'] {")).toContain(
            'width: 8px',
        );
        expect(ruleOf("[data-grip] > [data-part='split-handle']::after {")).toContain(
            'background-color: var(--color-border-strong)',
        );
    });

    it('carries none by default', () => {
        render(
            <SplitPane value={40} onValueChange={vi.fn()} label="Resize panels">
                <SplitHalf>first half</SplitHalf>
                <SplitHalf>second half</SplitHalf>
            </SplitPane>,
        );

        expect(screen.getByRole('separator').parentElement).not.toHaveAttribute('data-grip');
    });
});
