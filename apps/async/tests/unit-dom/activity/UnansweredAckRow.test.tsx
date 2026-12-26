import { byPart } from '@mandor/ui/testing';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { UnansweredAckRow } from '../../../src/renderer/activity/components/row/UnansweredAckRow.js';
import { AppProviders } from '../support/app-providers.js';
import { messageEntryOf } from '../support/activity-entries.js';

describe('the close of an unanswered wait', () => {
    it('says how long it waited, in one line like any other', () => {
        render(
            <AppProviders>
                <UnansweredAckRow
                    entry={messageEntryOf({
                        data: '',
                        elapsedMs: 2500,
                        event: 'chat:message',
                        timedOut: true,
                    })}
                />
            </AppProviders>,
        );

        expect(byPart('activity-row')).toHaveTextContent('No reply after 2.5 s');
        expect(screen.getByRole('img', { name: 'No reply · chat:message' })).toBeVisible();
    });
});
