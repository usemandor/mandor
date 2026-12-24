import { EditorRailButton } from '@mandor/ui';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { DocSurface } from '../src/components/surface/DocSurface.js';
import type { DocSurfaceView } from '../src/doc-view-state.js';

import { AppProviders } from './support/app-providers.js';

const KEY = 'mandor://local-apis/events/doc/guia.md';
const DOC = {
    label: 'Doc editor',
    modelKey: KEY,
    onChange: vi.fn(),
    place: KEY,
    value: '# Guía\n',
};

const READING: DocSurfaceView = { mode: 'read', preview: false };

function surface(view: DocSurfaceView) {
    const onView = vi.fn();

    render(<DocSurface doc={DOC} onView={onView} view={view} />, { wrapper: AppProviders });

    return { onView };
}

/** The surface with its view kept where it is drawn, as a description keeps it. */
function Kept() {
    const [view, setView] = useState(READING);

    return (
        <DocSurface
            doc={DOC}
            onView={(patch) => {
                setView({ ...view, ...patch });
            }}
            view={view}
        />
    );
}

function button(name: string): HTMLElement {
    return screen.getByRole('button', { name });
}

function offered(name: string): HTMLElement | null {
    return screen.queryByRole('button', { name });
}

describe('the views of a doc, in the rail beside it (DocRail)', () => {
    it('offers only the way to write while the page is read', () => {
        const { onView } = surface(READING);

        expect(screen.getByRole('heading', { level: 1, name: 'Guía' })).toBeVisible();
        expect(screen.queryByRole('group', { name: 'Doc editor' })).toBeNull();
        expect(offered('Read')).toBeNull();
        expect(offered('Preview')).toBeNull();

        fireEvent.click(button('Edit'));

        expect(onView).toHaveBeenCalledWith({ mode: 'write' });
    });

    it('offers the way to read and the page beside while the markdown is written', async () => {
        const { onView } = surface({ mode: 'write', preview: false });

        expect((await editorAt(0)).text()).toBe('# Guía\n');
        expect(screen.queryByRole('heading', { name: 'Guía' })).toBeNull();
        expect(offered('Edit')).toBeNull();
        expect(button('Preview')).toHaveAttribute('aria-pressed', 'false');

        fireEvent.click(button('Preview'));
        fireEvent.click(button('Read'));

        expect(onView.mock.calls).toEqual([[{ preview: true }], [{ mode: 'read' }]]);
    });

    it('shows the page beside the markdown as pressed in, and closes it from there', async () => {
        const { onView } = surface({ mode: 'write', preview: true });

        await editorAt(0);

        expect(offered('Edit')).toBeNull();
        expect(button('Preview')).toHaveAttribute('aria-pressed', 'true');

        fireEvent.click(button('Preview'));

        expect(onView).toHaveBeenCalledWith({ preview: false });
    });

    /** The editor takes the focus as it opens; the button stays the same, so the way back keeps it. */
    it('is one button on both sides, which keeps the focus on the way back to the page', async () => {
        render(<Kept />, { wrapper: AppProviders });

        const way = button('Edit');

        fireEvent.click(way);
        await editorAt(0);

        expect(button('Read')).toBe(way);

        act(() => {
            way.focus();
        });
        fireEvent.click(way);

        expect(button('Edit')).toBe(way);
        expect(way).toHaveFocus();
    });

    it('puts what the place writes inside first in that same rail', () => {
        render(
            <DocSurface doc={DOC} onView={vi.fn()} view={READING}>
                <EditorRailButton icon="check-all" label="Wait for ack" />
            </DocSurface>,
            { wrapper: AppProviders },
        );

        const rail = screen.getByRole('toolbar', { name: 'Editor actions' });
        const inRail = within(rail).getByRole('button', { name: 'Wait for ack' });

        expect(screen.getAllByRole('toolbar')).toHaveLength(1);
        expect(inRail.compareDocumentPosition(button('Edit'))).toBe(
            Node.DOCUMENT_POSITION_FOLLOWING,
        );
    });
});
