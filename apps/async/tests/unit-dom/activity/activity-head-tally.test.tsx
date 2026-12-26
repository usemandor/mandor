import { MessagesProvider } from '@mandor/i18n';
import type { ActivityRecord } from '@mandor/ipc';
import { TooltipProvider } from '@mandor/ui';
import { allByPart, byPart } from '@mandor/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { ActivityEntry } from '../../../src/renderer/activity/activity-entry.js';
import { ActivityTally } from '../../../src/renderer/activity/components/panel/ActivityTally.js';

function entry(id: string, direction: 'in' | 'out', bytes: number): ActivityEntry {
    const record: ActivityRecord = { at: 1, data: 'hola', direction };

    return {
        at: record.at,
        bytes,
        detail: { ...record, environmentId: null },
        id,
        kind: 'connection-message',
    };
}

function draw(entries: readonly ActivityEntry[]): void {
    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider delayDuration={0}>
                <ActivityTally entries={entries} />
            </TooltipProvider>
        </MessagesProvider>,
    );
}

describe('the tally beside the title of the timeline', () => {
    it('counts the entries and their bytes, in and out, in a lighter ink', () => {
        draw([entry('one', 'in', 8), entry('two', 'out', 7), entry('three', 'in', 40)]);

        const tally = byPart('activity-tally');

        expect(tally).toHaveTextContent(/^3/);
        const [inbound, outbound] = allByPart('activity-tally-side');

        expect(inbound).toHaveTextContent('2 · 48 B');
        expect(outbound).toHaveTextContent('1 · 7 B');
        expect(tally).toHaveClass('text-text-secondary');
        expect(screen.getByRole('img', { name: 'Received' })).toHaveClass('text-text-iris');
        expect(screen.getByRole('img', { name: 'Sent' })).toHaveClass('text-text-info');
    });

    it('says nothing moved while the timeline is empty', () => {
        draw([]);

        expect(byPart('activity-tally')).toHaveTextContent(/^0\s*0 · 0 B\s*0 · 0 B$/);
    });

    /** The room of the head decides, never the length of a number: nothing moves as entries come. */
    it('gives way by the width of the head: the bytes first, then what crossed', () => {
        draw([entry('one', 'in', 8)]);

        const [inbound] = allByPart('activity-tally-side');

        expect(inbound).toHaveClass('@max-md:hidden', 'whitespace-nowrap');
        expect(inbound?.lastElementChild).toHaveTextContent('· 8 B');
        expect(inbound?.lastElementChild).toHaveClass('@max-xl:hidden');
    });

    it('says the whole of a side on hover, to the byte', async () => {
        draw([entry('one', 'in', 40_250)]);

        const [inbound] = allByPart('activity-tally-side');

        fireEvent.pointerMove(inbound ?? document.body);

        await expect(screen.findByRole('tooltip')).resolves.toHaveTextContent(
            'Received: 1 · 40,250 bytes',
        );
    });
});
