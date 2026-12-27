import { MessagesProvider } from '@mandor/i18n';
import { parseConnection, type Connection } from '@mandor/schema';
import { TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { SettingsRetrySection } from '../../../../src/renderer/features/connections/components/dialog/SettingsRetrySection.js';

afterEach(cleanup);

const written: { retry: Connection['retry'] } = { retry: undefined };

/** A connection that keeps what its retry section writes, as the tab does. */
function Held({ retry }: { retry?: Connection['retry'] }) {
    const [connection, setConnection] = useState<Connection>(() =>
        parseConnection({
            environmentId: null,
            headers: [],
            id: 'orders',
            name: 'Orders',
            transport: 'websocket',
            url: 'ws://localhost:3000',
            ...(retry === undefined ? {} : { retry }),
        }),
    );

    return (
        <SettingsRetrySection
            connection={connection}
            onConnectionChange={(changes) => {
                written.retry = changes.retry ?? undefined;
                setConnection({ ...connection, ...changes });
            }}
        />
    );
}

function draw(retry?: Connection['retry']): void {
    written.retry = undefined;
    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <Held retry={retry} />
            </TooltipProvider>
        </MessagesProvider>,
    );
}

/** Types a count key by key, as a person does, and leaves the field. */
function type(name: string, text: string): void {
    const field = screen.getByRole('textbox', { name });

    fireEvent.focus(field);

    for (let length = 1; length <= text.length; length += 1) {
        fireEvent.input(field, { target: { textContent: text.slice(0, length) } });
    }

    fireEvent.blur(field);
}

describe('the waits of a retry', () => {
    it('stops the attempts at the ceiling of the domain', () => {
        draw();
        type('Attempts', '200');

        expect(written.retry).toEqual({ attempts: 100 });
    });

    it('raises the longest wait with a first wait typed above it', () => {
        draw();
        type('Initial wait', '20000');

        expect(written.retry).toEqual({ initialWaitMs: 20_000, maximumWaitMs: 20_000 });
    });

    /** The first keys of a number are smaller than itself: they must not drag the other down. */
    it('leaves the first wait following the defaults while a longer one is typed', () => {
        draw();
        type('Maximum wait', '9000');

        expect(written.retry).toEqual({ maximumWaitMs: 9_000 });
    });

    it('gives the first wait back what it held while a longer one is typed', () => {
        draw({ initialWaitMs: 700 });
        type('Maximum wait', '9000');

        expect(written.retry).toEqual({ initialWaitMs: 700, maximumWaitMs: 9_000 });
    });

    it('lowers the first wait with a longest wait typed below it', () => {
        draw();
        type('Maximum wait', '300');

        expect(written.retry).toEqual({ initialWaitMs: 300, maximumWaitMs: 300 });
    });
});
