import type { ConnectionTransport } from '@mandor/schema';
import { byPart } from '@mandor/ui/testing';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { NothingMounted } from '../../../../src/renderer/features/connections/components/panel/NothingMounted.js';
import { AppProviders } from '../../support/app-providers.js';

/** The outline of the mark that is drawn: what tells one glyph from another. */
function mark(): string {
    return byPart('nothing-mounted').querySelector('svg')?.innerHTML ?? '';
}

function show(transport: ConnectionTransport): void {
    render(
        <NothingMounted transport={transport}>
            <button type="button">Way out</button>
        </NothingMounted>,
        { wrapper: AppProviders },
    );
}

describe('the half of a connection with nothing mounted on it (NothingMounted)', () => {
    it.each<[ConnectionTransport, string]>([
        ['websocket', 'No message open'],
        ['socketio', 'No message open'],
        ['graphql', 'No operation open'],
    ])(
        'says what is missing in the words of %s, and keeps the way out inside',
        (transport, title) => {
            show(transport);

            expect(screen.getByText(title)).toBeVisible();
            expect(byPart('nothing-mounted')).toContainElement(
                screen.getByRole('button', { name: 'Way out' }),
            );
        },
    );

    it('says nothing is missing on a connection that only listens', () => {
        render(<NothingMounted transport="sse" />, { wrapper: AppProviders });

        expect(screen.queryByText(/open/u)).toBeNull();
    });

    it('wears the mark of its own transport', () => {
        const marks = (['websocket', 'socketio', 'graphql'] as const).map((transport) => {
            const { unmount } = render(<NothingMounted transport={transport} />, {
                wrapper: AppProviders,
            });
            const drawn = mark();

            unmount();

            return drawn;
        });

        expect(new Set(marks).size).toBe(3);
        expect(marks).not.toContain('');
    });
});
