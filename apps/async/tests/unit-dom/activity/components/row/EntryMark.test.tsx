import { cleanup, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { ActivityEntry } from '../../../../../src/renderer/activity/activity-entry.js';
import { EntryMark } from '../../../../../src/renderer/activity/components/row/EntryMark.js';
import { AppProviders } from '../../../support/app-providers.js';
import {
    faultEntryOf,
    messageEntryOf,
    scriptEntryOf,
    statusEntryOf,
} from '../../../support/activity-entries.js';

const BROKEN = { error: { errorName: 'Error', message: 'x' } };

const CASES: [ActivityEntry, string][] = [
    [messageEntryOf(), 'inbound'],
    [messageEntryOf({ direction: 'out' }), 'outbound'],
    [messageEntryOf({ replyTo: 'ack-1' }), 'outbound'],
    [statusEntryOf('connected'), 'opened'],
    [statusEntryOf('disconnected'), 'quiet'],
    [messageEntryOf({ replyTo: 'ack-1', timedOut: true }), 'failed'],
    [faultEntryOf(), 'failed'],
    [scriptEntryOf(), 'quiet'],
    [scriptEntryOf(BROKEN), 'failed'],
    [messageEntryOf({ graphql: { message: 'lost', operationId: 'op-1' } }), 'quiet'],
];

describe('the mark of each sort of entry', () => {
    it('wears the colour of what it represents, with its own glyph', () => {
        for (const [entry, tone] of CASES) {
            render(
                <AppProviders>
                    <EntryMark entry={entry} label="Mark" />
                </AppProviders>,
            );

            const mark = screen.getByRole('img');

            expect(mark).toHaveAttribute('data-tone', tone);
            expect(mark.querySelector('svg')).not.toBeNull();
            expect(mark).toHaveAccessibleName('Mark');
            cleanup();
        }
    });
});
