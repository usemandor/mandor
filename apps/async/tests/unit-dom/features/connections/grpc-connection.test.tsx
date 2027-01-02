import { grpcContractStore } from '@mandor/grpc-editor';
import { success } from '@mandor/ipc';
import { createConnection, type Connection } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { EditorRail } from '@mandor/ui';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../src/renderer/app/async-bridge.js';
import { grpcComposerStore } from '../../../../src/renderer/events/composer-events-store.js';
import { GrpcConnectionMethod } from '../../../../src/renderer/features/connections/components/panel/GrpcConnectionMethod.js';
import { WriteMessage } from '../../../../src/renderer/features/connections/components/panel/WriteMessage.js';
import { GrpcRailLead } from '../../../../src/renderer/features/connections/components/strip/GrpcRailLead.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/connections-store.js';
import { useComposedSchema } from '../../../../src/renderer/features/connections/hooks/useComposedSchema.js';
import { useConnectionGrpcPlace } from '../../../../src/renderer/features/connections/hooks/useConnectionGrpcPlace.js';
import { connectionGrpcPlace } from '../../../../src/renderer/features/connections/lib/connection-grpc-place.js';
import { liveOperationsStore } from '../../../../src/renderer/operation-composer/live-operations-store.js';
import { AppProviders } from '../../support/app-providers.js';
import { flush } from '../../support/flush.js';

const METHOD = 'shop.Orders/Talk';

const CONTRACT = {
    definitions: JSON.stringify({ 'shop.Order': { type: 'object' } }),
    missing: [],
    services: [
        {
            comment: null,
            name: 'shop.Orders',
            methods: [
                {
                    comment: null,
                    example: '{"id":""}',
                    input: 'shop.Order',
                    kind: 'bidi' as const,
                    name: 'Talk',
                    path: METHOD,
                },
            ],
        },
    ],
};

const ORDERS: Connection = createConnection({
    id: 'alpha',
    name: 'Orders',
    transport: 'grpc',
    url: 'grpc://127.0.0.1:1',
});

async function openMenu(button: RegExp): Promise<void> {
    await act(async () => {
        fireEvent.pointerDown(screen.getByRole('button', { name: button }), {
            button: 0,
            ctrlKey: false,
        });
        await new Promise((resolve) => requestAnimationFrame(resolve));
    });
}

function begin(sending: boolean): void {
    liveOperationsStore.getState().begin('alpha', {
        name: 'Orders/Talk',
        operationId: 'c1',
        startedAt: 1,
        call: { method: METHOD, sending, waiting: false },
    });
}

function drawRail(onSend = vi.fn()): void {
    render(
        <EditorRail label="Editor actions">
            <GrpcRailLead connectionId="alpha" onSend={onSend} />
        </EditorRail>,
        { wrapper: AppProviders },
    );
}

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    connectionsStore.getState().reset();
    connectionsStore.getState().upsertConnection(ORDERS);
    grpcComposerStore.getState().reset();
    liveOperationsStore.getState().reset();
    grpcContractStore.setState({ facts: {}, held: {}, revision: 0 });
    vi.spyOn(asyncBridge.ws, 'grpcContract').mockResolvedValue(success(CONTRACT));
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('where the contract of a connection is filed', () => {
    it('is its definition when it has one, and else the server it dials', () => {
        const defined = { ...ORDERS, grpc: { definition: 'orders' } };

        expect(connectionGrpcPlace('events', defined, 'local')).toBe(
            connectionGrpcPlace('events', defined, 'staging'),
        );
        expect(connectionGrpcPlace('events', ORDERS, 'local')).not.toBe(
            connectionGrpcPlace('events', ORDERS, 'staging'),
        );

        const { result } = renderHook(() => useConnectionGrpcPlace('alpha'), {
            wrapper: AppProviders,
        });

        expect(result.current).toMatchObject({ connection: ORDERS, workspaceId: 'events' });
        expect(result.current.place).toContain(ORDERS.url);
    });
});

describe('the method of a gRPC connection', () => {
    it('writes the method picked and its example into what is composed', async () => {
        render(<GrpcConnectionMethod connectionId="alpha" />, { wrapper: AppProviders });
        await act(() => flush());
        await openMenu(/Choose method/);
        fireEvent.click(screen.getByRole('menuitem', { name: /^Talk/ }));
        await act(() => flush());

        expect(grpcComposerStore.getState().byConnection['alpha']).toMatchObject({
            event: METHOD,
            payload: '{"id":""}',
        });

        const composed = (schema: string) =>
            renderHook(() => useComposedSchema('alpha', { event: METHOD, schema }), {
                wrapper: AppProviders,
            }).result.current;

        expect(composed('')).toContain('#/$defs/shop.Order');
        expect(composed('{"type":"string"}')).toBe('{"type":"string"}');
    });

    it('opens a blank message to write by hand', () => {
        render(<WriteMessage connectionId="alpha" transport="grpc" />, { wrapper: AppProviders });
        fireEvent.click(screen.getByRole('button', { name: 'Write a message' }));

        expect(grpcComposerStore.getState().byConnection['alpha']).toMatchObject({
            event: '',
            payload: '',
        });
    });
});

describe('what leads the rail of a gRPC connection', () => {
    beforeEach(() => {
        grpcComposerStore.getState().setEvent('alpha', METHOD);
    });

    it('offers only to start a call while none is alive', () => {
        const onSend = vi.fn();

        drawRail(onSend);
        fireEvent.click(screen.getByRole('button', { name: 'Start call' }));

        expect(onSend).toHaveBeenCalledOnce();
        expect(screen.queryByRole('button', { name: 'End sending' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Cancel call' })).toBeNull();
    });

    it('sends, ends the sending and cancels the call that takes messages', async () => {
        const end = vi.spyOn(asyncBridge.ws, 'callEnd').mockResolvedValue(success({}));
        const cancel = vi.spyOn(asyncBridge.ws, 'callCancel').mockResolvedValue(success({}));

        begin(true);
        drawRail();

        expect(screen.getByRole('button', { name: 'Send' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Start another call' })).toBeVisible();

        fireEvent.click(screen.getByRole('button', { name: 'End sending' }));
        await act(() => flush());

        await vi.waitFor(() => {
            expect(end).toHaveBeenCalledWith({ connectionId: 'alpha', callId: 'c1' });
        });
        expect(screen.queryByRole('button', { name: 'End sending' })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Cancel call' }));
        await act(() => flush());

        expect(cancel).toHaveBeenCalledWith({ connectionId: 'alpha', callId: 'c1' });
    });

    it('starts another call beside the one alive', async () => {
        const start = vi.spyOn(asyncBridge.ws, 'callStart').mockResolvedValue(success({}));

        begin(true);
        drawRail();
        fireEvent.click(screen.getByRole('button', { name: 'Start another call' }));
        await act(() => flush());

        await vi.waitFor(() => {
            expect(start).toHaveBeenCalledOnce();
        });
    });
});
