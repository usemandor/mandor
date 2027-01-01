import { MessagesProvider } from '@mandor/i18n';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { byPart } from '@mandor/ui/testing';

import { ConnectionFaultRow } from '../../../../../src/renderer/activity/components/row/ConnectionFaultRow.js';
import { formatActivityTime } from '../../../../../src/renderer/activity/lib/format-activity-time.js';
import { faultEntryOf } from '../../../support/activity-entries.js';

function Wrapper({ children }: { children: ReactNode }) {
    return <MessagesProvider preferences={{ language: 'es' }}>{children}</MessagesProvider>;
}

describe('the row of a network failure', () => {
    it('says the failure in words, from its code alone', () => {
        render(<ConnectionFaultRow entry={faultEntryOf('ws-open-failed')} />, { wrapper: Wrapper });

        expect(byPart('activity-fault-row')).toHaveTextContent('No se pudo abrir la conexión.');
    });

    it('says the first line of what the server answered, ahead of the words of the code', () => {
        const entry = faultEntryOf('ws-open-rejected');
        const answer = 'HTTP 401 Unauthorized\ncontent-type: text/plain';

        render(<ConnectionFaultRow entry={{ ...entry, detail: { ...entry.detail, answer } }} />, {
            wrapper: Wrapper,
        });

        expect(byPart('activity-fault-row')).toHaveTextContent(
            'HTTP 401 Unauthorized · El servidor rechazó la conexión. Revisa la URL, los headers y la auth.',
        );
        expect(byPart('activity-fault-row')).not.toHaveTextContent('content-type');
    });

    it('names the schemes of the connection the address does not match', () => {
        const entry = faultEntryOf('ws-url-scheme');

        render(
            <ConnectionFaultRow
                entry={{ ...entry, detail: { ...entry.detail, transport: 'mqtt' } }}
            />,
            { wrapper: Wrapper },
        );

        expect(byPart('activity-fault-row')).toHaveTextContent('mqtt://, mqtts://, ws://, wss://');
        expect(byPart('activity-fault-row')).not.toHaveTextContent('{{');
    });

    it('marks the row with the error state of the connection', () => {
        render(<ConnectionFaultRow entry={faultEntryOf()} />, { wrapper: Wrapper });

        expect(screen.getByRole('img', { name: 'Error' })).toHaveAttribute('data-tone', 'failed');
    });

    it('sits at the moment it happened', () => {
        const entry = faultEntryOf('ws-send-failed', 1_700_000_000_000);

        render(<ConnectionFaultRow entry={entry} />, { wrapper: Wrapper });

        const time = byPart('activity-fault-row').querySelector('time');

        expect(time).toHaveAttribute('dateTime', new Date(entry.at).toISOString());
        expect(time).toHaveTextContent(formatActivityTime(entry.at, 'en'));
    });
});
