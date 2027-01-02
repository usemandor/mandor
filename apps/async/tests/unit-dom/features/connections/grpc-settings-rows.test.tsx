import { createConnection } from '@mandor/schema';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GrpcSettingsRows } from '../../../../src/renderer/features/connections/components/dialog/GrpcSettingsRows.js';
import { AppProviders } from '../../support/app-providers.js';

afterEach(cleanup);

function draw(grpc?: { authority?: string; includeDefaults?: boolean }) {
    const change = vi.fn();
    const connection = createConnection({
        id: 'alpha',
        name: 'Orders',
        transport: 'grpc',
        url: 'grpcs://orders.test:443',
    });

    render(
        <GrpcSettingsRows
            connection={grpc === undefined ? connection : { ...connection, grpc }}
            onConnectionChange={change}
        />,
        { wrapper: AppProviders },
    );

    return change;
}

function write(name: string, text: string): void {
    const field = screen.getByRole('textbox', { name });

    field.textContent = text;
    fireEvent.input(field);
}

describe('the settings a gRPC connection dials with', () => {
    it('writes the authority it calls, and drops it once emptied', () => {
        const change = draw();

        write('Authority', 'orders.internal');

        expect(change).toHaveBeenLastCalledWith({ grpc: { authority: 'orders.internal' } });

        cleanup();

        const emptied = draw({ authority: 'orders.internal' });

        write('Authority', '');

        expect(emptied).toHaveBeenLastCalledWith({ grpc: { authority: undefined } });
    });

    it('writes a deadline and a keepalive only when there is one', () => {
        const change = draw();

        write('Deadline', '5000');

        expect(change).toHaveBeenLastCalledWith({ grpc: { deadlineMs: 5000 } });

        write('Keepalive', '30000');

        expect(change).toHaveBeenLastCalledWith({ grpc: { keepaliveMs: 30_000 } });
    });

    it('includes the default values unless turned off', () => {
        const change = draw();
        const toggle = screen.getByRole('switch', { name: 'Include default values' });

        expect(toggle).toBeChecked();

        fireEvent.click(toggle);

        expect(change).toHaveBeenLastCalledWith({ grpc: { includeDefaults: false } });
    });

    it('bounds the messages of a call and keeps the certificate verified', () => {
        draw();

        expect(screen.getByText(/A larger message ends its call/)).toBeVisible();
        expect(screen.getByText(/grpcs/)).toBeVisible();
    });
});
