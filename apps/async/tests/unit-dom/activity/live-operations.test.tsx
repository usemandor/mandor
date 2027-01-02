import { MessagesProvider } from '@mandor/i18n';
import { failure, success } from '@mandor/ipc';
import { TooltipProvider } from '@mandor/ui';
import { allByPart, byPart } from '@mandor/ui/testing';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LiveOperations } from '../../../src/renderer/activity/components/panel/LiveOperations.js';
import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { liveOperationsStore } from '../../../src/renderer/operation-composer/live-operations-store.js';

/** Local clock times, so the strip reads the same wherever the suite runs. */
const FIRST_AT = new Date(2024, 0, 15, 9, 5, 7).getTime();
const SECOND_AT = new Date(2024, 0, 15, 9, 5, 12).getTime();

function draw(connectionId: string | undefined) {
    return render(
        <MessagesProvider preferences={{ language: 'es' }}>
            <TooltipProvider>
                <LiveOperations connectionId={connectionId} />
            </TooltipProvider>
        </MessagesProvider>,
    );
}

describe('the operations alive on a connection', () => {
    beforeEach(() => {
        liveOperationsStore.getState().reset();
    });

    afterEach(() => {
        // The window goes first: resetting a store under a mounted tree is an update outside act.
        cleanup();

        liveOperationsStore.getState().reset();
    });

    it('is not there while the connection has none', () => {
        draw('alpha');

        expect(allByPart('live-operations')).toHaveLength(0);
    });

    it('is not there for a timeline that belongs to no connection', () => {
        liveOperationsStore
            .getState()
            .begin('alpha', { name: 'Tick', operationId: 'op-1', startedAt: 1 });

        draw(undefined);

        expect(allByPart('live-operations')).toHaveLength(0);
    });

    it('lists each one by its name, an unnamed one as an anonymous operation', () => {
        liveOperationsStore
            .getState()
            .begin('alpha', { name: 'Tick', operationId: 'op-1', startedAt: 1 });
        liveOperationsStore
            .getState()
            .begin('alpha', { name: null, operationId: 'op-2', startedAt: 2 });
        liveOperationsStore
            .getState()
            .begin('beta', { name: 'Other', operationId: 'op-3', startedAt: 3 });

        draw('alpha');

        const strip = byPart('live-operations');

        expect(within(strip).getByText('Tick')).toBeVisible();
        expect(within(strip).getByText('Operación anónima')).toBeVisible();
        expect(within(strip).queryByText('Other')).toBeNull();
    });

    it('stops the one asked for and takes it off the list', () => {
        const stop = vi.spyOn(asyncBridge.ws, 'operationStop').mockResolvedValue(success({}));

        liveOperationsStore
            .getState()
            .begin('alpha', { name: 'Tick', operationId: 'op-1', startedAt: FIRST_AT });
        liveOperationsStore
            .getState()
            .begin('alpha', { name: 'Tock', operationId: 'op-2', startedAt: SECOND_AT });

        draw('alpha');
        fireEvent.click(
            screen.getByRole('button', { name: 'Detener Tick, iniciada a las 09:05:07' }),
        );

        expect(stop).toHaveBeenCalledWith({ connectionId: 'alpha', operationId: 'op-1' });
        expect(screen.queryByRole('button', { name: /^Detener Tick/u })).toBeNull();
        expect(screen.getByRole('button', { name: /^Detener Tock/u })).toBeVisible();
    });

    it('shows the time each one started, beside its name', () => {
        liveOperationsStore
            .getState()
            .begin('alpha', { name: 'Tick', operationId: 'op-1', startedAt: FIRST_AT });

        draw('alpha');

        const started = within(byPart('live-operation')).getByRole('time');

        expect(started).toHaveTextContent('09:05:07');
        expect(started).toHaveAttribute('dateTime', new Date(FIRST_AT).toISOString());
    });

    /** An ordinal changes meaning the moment the first one ends; the time it started does not. */
    it('tells two operations of one name apart by when each started, since a stopped one would shift an ordinal', () => {
        const stop = vi.spyOn(asyncBridge.ws, 'operationStop').mockResolvedValue(success({}));

        liveOperationsStore
            .getState()
            .begin('alpha', { name: 'Tick', operationId: 'op-1', startedAt: FIRST_AT });
        liveOperationsStore
            .getState()
            .begin('alpha', { name: 'Tick', operationId: 'op-2', startedAt: SECOND_AT });

        draw('alpha');

        expect(
            screen.getAllByRole('button').map((button) => button.getAttribute('aria-label')),
        ).toEqual([
            'Detener Tick, iniciada a las 09:05:07',
            'Detener Tick, iniciada a las 09:05:12',
        ]);

        fireEvent.click(
            screen.getByRole('button', { name: 'Detener Tick, iniciada a las 09:05:12' }),
        );

        expect(stop).toHaveBeenCalledWith({ connectionId: 'alpha', operationId: 'op-2' });
        expect(
            screen.getByRole('button', { name: 'Detener Tick, iniciada a las 09:05:07' }),
        ).toBeVisible();
    });

    it('still takes it off the list when main refused to stop it', () => {
        vi.spyOn(asyncBridge.ws, 'operationStop').mockResolvedValue(
            failure('ws-send-failed', 'down'),
        );

        liveOperationsStore
            .getState()
            .begin('alpha', { name: 'Tick', operationId: 'op-1', startedAt: FIRST_AT });

        draw('alpha');
        fireEvent.click(screen.getByRole('button', { name: /^Detener Tick/u }));

        expect(allByPart('live-operations')).toHaveLength(0);
    });
});

describe('the calls alive on a gRPC connection', () => {
    beforeEach(() => {
        liveOperationsStore.getState().reset();
    });

    afterEach(() => {
        cleanup();
        liveOperationsStore.getState().reset();
    });

    it('marks each as a call and says which still waits for the server to take it', () => {
        liveOperationsStore.getState().begin('alpha', {
            name: 'Orders/Talk',
            operationId: 'c1',
            startedAt: FIRST_AT,
            call: { method: 'shop.Orders/Talk', sending: true, waiting: true },
        });

        draw('alpha');

        const row = byPart('live-operation');

        expect(row).toHaveTextContent('Orders/Talk');
        expect(row).toHaveTextContent('En espera');
    });
});
