import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CallEndingText } from '../../../src/renderer/response/CallEndingText.js';
import { EventBand } from '../../../src/renderer/response/EventBand.js';
import { EventDetail } from '../../../src/renderer/response/EventDetail.js';
import { EventMark } from '../../../src/renderer/response/EventMark.js';
import { EventReader } from '../../../src/renderer/response/EventReader.js';
import { nothingMore } from '../../../src/renderer/response/lib/nothing-more.js';
import { AppProviders } from '../support/app-providers.js';

const ENDING = { code: 12, details: [], message: 'not here\nyet', status: 'UNIMPLEMENTED' };
const ENDED = { data: JSON.stringify(ENDING), event: 'status', seq: 4 };

afterEach(cleanup);

describe('one event read whole', () => {
    it('marks what the server sent apart from the end of a call (EventMark)', () => {
        render(
            <>
                <EventMark ended={false} />
                <EventMark ended />
            </>,
            { wrapper: AppProviders },
        );

        expect(screen.getByRole('img', { name: 'Received' })).toBeVisible();
        expect(screen.getByRole('img', { name: 'Call ended' })).toBeVisible();
    });

    it('says in its band only what is known of the event, and closes from it (EventBand)', () => {
        const onClose = vi.fn<() => void>();

        render(
            <EventBand
                ended={false}
                event={{ data: 'abc', seq: 1_234 }}
                onClose={onClose}
                source="stream"
            />,
            { wrapper: AppProviders },
        );

        expect(document.querySelector('[data-part="event-facts"]')).toHaveTextContent(
            /^Event 1,?2343 B$/u,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Close the event' }));

        expect(onClose).toHaveBeenCalledOnce();
    });

    it('says why a call ended as the server wrote it (CallEndingText)', () => {
        render(<CallEndingText ending={ENDING} />, { wrapper: AppProviders });

        expect(screen.getByText('UNIMPLEMENTED (12)')).toBeVisible();
        expect(screen.getByText(/not here/u).textContent).toBe('not here\nyet');
    });

    it('opens the reader for what a server sent and the words for how it ended (EventDetail)', () => {
        const onClose = (): void => undefined;
        const view = render(<EventDetail event={ENDED} onClose={onClose} source="stream" />, {
            wrapper: AppProviders,
        });

        expect(document.querySelector('[data-part="event-reader"]')).not.toBeNull();
        expect(document.querySelector('[data-part="call-ending"]')).toBeNull();

        view.rerender(<EventDetail event={ENDED} onClose={onClose} source="call" />);

        expect(document.querySelector('[data-part="event-reader"]')).toBeNull();
        expect(document.querySelector('[data-part="call-ending"]')).not.toBeNull();
    });

    it('has the whole event from the start: there is no more of it to ask for (EventReader)', () => {
        render(<EventReader event={{ data: '{"n":1}', seq: 1 }} />, { wrapper: AppProviders });

        expect(screen.getByRole('button', { name: /copy/iu })).toBeVisible();
        expect(nothingMore).not.toThrow();
    });
});
