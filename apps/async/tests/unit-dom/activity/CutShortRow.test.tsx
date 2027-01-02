import { byPart } from '@mandor/ui/testing';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ActivityDetail } from '../../../src/renderer/activity/components/dock/ActivityDetail.js';
import { ConnectionMessageRow } from '../../../src/renderer/activity/components/row/ConnectionMessageRow.js';
import { CutShortRow } from '../../../src/renderer/activity/components/row/CutShortRow.js';
import { AppProviders } from '../support/app-providers.js';
import { messageEntryOf } from '../support/activity-entries.js';

const UNSENT = messageEntryOf({
    data: '{"id":7}',
    direction: 'out',
    event: 'order',
    unsent: true,
});

describe('the line of what a dropped connection left undone', () => {
    it('says a send never left, and weighs nothing', () => {
        render(
            <AppProviders>
                <ConnectionMessageRow entry={UNSENT} />
            </AppProviders>,
        );

        const row = byPart('activity-row');

        expect(row).toHaveTextContent('Not sent: the connection dropped first');
        expect(row).not.toHaveTextContent('8 B');
        expect(screen.getByRole('img', { name: 'Not sent · order' })).toBeVisible();
    });

    it('says nobody knows what became of an emission whose answer was still to come', () => {
        render(
            <AppProviders>
                <CutShortRow
                    entry={messageEntryOf({ data: '', event: 'order', lost: true, replyTo: 'a' })}
                />
            </AppProviders>,
        );

        expect(byPart('activity-row')).toHaveTextContent(
            'Result unknown: the connection dropped before the server answered',
        );
        expect(screen.getByRole('img', { name: 'No reply · order' })).toBeVisible();
    });

    /** What was written is what the reader wants back, to send it again. */
    it('keeps the payload of a send that never left in its detail', () => {
        render(
            <AppProviders>
                <ActivityDetail entry={UNSENT} />
            </AppProviders>,
        );

        expect(byPart('activity-dock-summary')).toHaveTextContent('Not sent');
        expect(byPart('activity-detail')).toHaveAttribute('data-format', 'json');
    });
});
