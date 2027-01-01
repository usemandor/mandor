import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { EventsPreview } from '../../../src/renderer/response/EventsPreview.js';
import type { BodyContent } from '../../../src/renderer/response/lib/body-content.js';
import { HeardContext, type Heard } from '../../../src/renderer/response/lib/heard-context.js';
import { AppProviders } from '../support/app-providers.js';

afterEach(cleanup);

/** What a preview is handed: the text is empty until every byte of the body is in. */
function content(body: string, complete = true): BodyContent {
    return {
        bytes: new TextEncoder().encode(body),
        dataUrl: null,
        kind: 'events',
        language: 'plaintext',
        text: complete ? body : '',
    };
}

function names(): (string | null)[] {
    return screen.queryAllByRole('option').map((row) => row.textContent);
}

describe('a body of events drawn as a list (EventsPreview)', () => {
    it('reads nothing of a body still coming, and all of it once it is in', () => {
        const body = 'data: one\n\ndata: two\n\n';
        const view = render(<EventsPreview content={content('data: one\n\n', false)} />, {
            wrapper: AppProviders,
        });

        expect(screen.getByText('Reading the body')).toBeVisible();
        expect(names()).toEqual([]);

        view.rerender(<EventsPreview content={content(body)} />);

        expect(screen.queryByText('Reading the body')).toBeNull();
        expect(screen.getAllByRole('option')).toHaveLength(2);
    });

    /** The standard drops an event the body ends in the middle of: it never happened. */
    it('lists no event the body ends before closing', () => {
        render(<EventsPreview content={content('data: whole\n\ndata: half\n')} />, {
            wrapper: AppProviders,
        });

        expect(screen.getAllByRole('option')).toHaveLength(1);
        expect(screen.queryByRole('option', { name: 'half' })).toBeNull();
    });

    it('lists what was heard arrive over what the body would read back', () => {
        const heard: Heard = {
            arriving: false,
            dropped: 0,
            events: [{ data: 'heard', seq: 1 }],
            oversized: 0,
        };

        render(
            <HeardContext value={heard}>
                <EventsPreview content={content('data: read\n\n', false)} />
            </HeardContext>,
            { wrapper: AppProviders },
        );

        expect(screen.getByRole('option', { name: 'heard' })).toBeVisible();
        expect(screen.queryByText('Reading the body')).toBeNull();
    });
});
