import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EventRow } from '../../../src/renderer/response/EventRow.js';
import type { HeardEvent } from '../../../src/renderer/response/lib/heard-events.js';
import { AppProviders } from '../support/app-providers.js';

afterEach(cleanup);

function draw(event: HeardEvent, open = false, onToggle = vi.fn()) {
    const view = render(<EventRow event={event} onToggle={onToggle} open={open} />, {
        wrapper: AppProviders,
    });

    return { ...view, onToggle };
}

function part(name: string): Element | null {
    return document.querySelector(`[data-part="${name}"]`);
}

describe('one event of an answer (EventRow)', () => {
    it('draws no name nor hour for an event that has none', () => {
        draw({ data: 'bare', seq: 1 });

        expect(part('event-name')).toBeNull();
        expect(screen.queryByRole('time')).toBeNull();
    });

    /** A stream of a language model sends events of hundreds of kilobytes: the line reads a start. */
    it('reads only the start of a long event in its line, and all of it once open', () => {
        const data = `${'a'.repeat(300)}THE-END`;
        const closed = draw({ data, seq: 1 });

        expect(screen.getByRole('option').textContent).not.toContain('THE-END');
        expect(part('event-content')).toBeNull();

        closed.unmount();
        draw({ data, seq: 1 }, true);

        expect(part('event-content')?.textContent).toBe(data);
    });

    it('keeps the lines of an event that is no JSON, and says which one was pressed', () => {
        const { onToggle } = draw({ data: 'first\n  second', seq: 7 }, true);

        expect(part('event-content')?.textContent).toBe('first\n  second');

        fireEvent.click(screen.getByRole('option', { name: 'first second' }));

        expect(onToggle).toHaveBeenCalledWith(7);
    });
});
