import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EventRow } from '../../../src/renderer/response/EventRow.js';
import type { HeardEvent } from '../../../src/renderer/response/lib/heard-events.js';
import { AppProviders } from '../support/app-providers.js';

afterEach(cleanup);

function draw(event: HeardEvent, onChoose = vi.fn()) {
    render(<EventRow event={event} onChoose={onChoose} open={false} />, {
        wrapper: AppProviders,
    });

    return onChoose;
}

describe('one event of an answer (EventRow)', () => {
    it('draws no name nor hour for an event that has none', () => {
        draw({ data: 'bare', seq: 1 });

        expect(document.querySelector('[data-part="event-name"]')).toBeNull();
        expect(screen.queryByRole('time')).toBeNull();
    });

    /** A stream of a language model sends events of hundreds of kilobytes: the line reads a start. */
    it('reads only the start of a long event in its line', () => {
        draw({ data: `${'a'.repeat(300)}THE-END`, seq: 1 });

        expect(screen.getByRole('option').textContent).not.toContain('THE-END');
    });

    it('says which event was pressed', () => {
        const event = { data: 'first\n  second', seq: 7 };
        const onChoose = draw(event);

        fireEvent.click(screen.getByRole('option', { name: 'first second' }));

        expect(onChoose).toHaveBeenCalledWith(event);
    });
});
