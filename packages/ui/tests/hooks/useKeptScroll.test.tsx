import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { useKeptScroll } from '../../src/hooks/useKeptScroll.js';
import { createViewMemory, type ViewMemory } from '../../src/lib/view-memory.js';

function View({ memory, place }: { memory: ViewMemory | null; place: string }) {
    const root = useRef<HTMLDivElement>(null);

    useKeptScroll(root, memory, place);

    return (
        <div data-part="view" ref={root}>
            <ul aria-label="Rows" />
        </div>
    );
}

function leave(memory: ViewMemory | null, place: string): void {
    const rows = screen.getByRole('list');

    rows.scrollTop = 75;
    fireEvent.scroll(rows);
    cleanup();
    render(<View memory={memory} place={place} />);
}

afterEach(cleanup);

describe('the scroll a view keeps', () => {
    it('is found again when the view is drawn again', () => {
        const memory = createViewMemory();

        render(<View memory={memory} place="list" />);
        leave(memory, 'list');

        expect(screen.getByRole('list').scrollTop).toBe(75);
    });

    it('belongs to its place in the memory', () => {
        const memory = createViewMemory();

        render(<View memory={memory} place="list" />);
        leave(memory, 'other');

        expect(screen.getByRole('list').scrollTop).toBe(0);
    });

    it('is kept by nobody without a memory, as in a dialog', () => {
        render(<View memory={null} place="list" />);
        leave(null, 'list');

        expect(screen.getByRole('list').scrollTop).toBe(0);
    });
});
