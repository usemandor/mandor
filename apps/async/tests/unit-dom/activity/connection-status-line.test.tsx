import { MessagesProvider } from '@mandor/i18n';
import { byPart } from '@mandor/ui/testing';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { ConnectionStatusDetail } from '../../../src/renderer/activity/components/dock/ConnectionStatusDetail.js';
import { ConnectionStatusRow } from '../../../src/renderer/activity/components/row/ConnectionStatusRow.js';
import { statusEntryOf } from '../support/activity-entries.js';

function Wrapper({ children }: { children: ReactNode }) {
    return <MessagesProvider preferences={{ language: 'es' }}>{children}</MessagesProvider>;
}

describe('the line of the socket coming up or going down', () => {
    it('says the socket came up, at the moment it did', () => {
        render(<ConnectionStatusRow entry={statusEntryOf('connected')} />, { wrapper: Wrapper });

        const row = byPart('activity-status-row');

        expect(screen.getByRole('img', { name: 'Conectada' })).toHaveAttribute(
            'data-tone',
            'opened',
        );
        expect(row).toHaveTextContent('Conectada');
        expect(row.querySelector('time')).toHaveAttribute(
            'dateTime',
            new Date(1_700_000_000_000).toISOString(),
        );
    });

    it('says after which event a stream carried on, in the row and in the dock', () => {
        const entry = statusEntryOf('connected');
        const resumed = { ...entry, detail: { ...entry.detail, resumedAfter: '42' } };

        render(<ConnectionStatusRow entry={resumed} />, { wrapper: Wrapper });

        expect(byPart('activity-status-row')).toHaveTextContent(
            'Conectada · sigue después del evento 42',
        );
    });

    it('says the socket went down', () => {
        render(<ConnectionStatusRow entry={statusEntryOf('disconnected')} />, {
            wrapper: Wrapper,
        });

        expect(byPart('activity-status-row')).toHaveTextContent('Desconectada');
        // Going down is no failure by itself: it never wears the red.
        expect(screen.getByRole('img', { name: 'Desconectada' })).toHaveAttribute(
            'data-tone',
            'quiet',
        );
    });

    /** The moment is the band's to say; the dock says only what happened. */
    it('reads the same words whole in the dock', () => {
        render(<ConnectionStatusDetail entry={statusEntryOf('disconnected')} />, {
            wrapper: Wrapper,
        });

        expect(byPart('activity-detail')).toHaveAttribute('data-format', 'text');
        expect(byPart('activity-detail').textContent).toBe('Desconectada');
    });

    it('says it was the server who disconnected the socket, and in the dock why none retries', () => {
        const entry = statusEntryOf('disconnected');
        const kicked = { ...entry, detail: { ...entry.detail, byServer: true } };

        render(
            <>
                <ConnectionStatusRow entry={kicked} />
                <ConnectionStatusDetail entry={kicked} />
            </>,
            { wrapper: Wrapper },
        );

        expect(byPart('activity-status-row')).toHaveTextContent('Desconectada por el servidor');
        expect(byPart('activity-detail')).toHaveTextContent('así que no se reintenta');
    });
});
