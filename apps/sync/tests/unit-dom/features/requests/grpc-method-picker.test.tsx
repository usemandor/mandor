import { success } from '@mandor/ipc';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { grpcContractStore } from '@mandor/grpc-editor';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import { GrpcMethod } from '../../../../src/renderer/features/requests/components/grpc/GrpcMethod.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import { AppProviders } from '../../support/app-providers.js';
import { CONTRACT, GET_ORDER, GRPC_RESOURCE, grpcRequest } from '../../support/grpc-fixtures.js';

/** Radix opens a menu on pointerdown; its filter takes the focus a frame later. */
async function openMenu(): Promise<void> {
    await act(async () => {
        fireEvent.pointerDown(screen.getByRole('button', { name: /Choose method/ }), {
            button: 0,
            ctrlKey: false,
        });
        await new Promise((resolve) => requestAnimationFrame(resolve));
        await Promise.resolve();
    });
}

beforeEach(() => {
    vi.restoreAllMocks();
    grpcContractStore.setState({ facts: {}, revision: 0 });
    vi.spyOn(syncBridge.grpc, 'contract').mockResolvedValue(success(CONTRACT));
});

afterEach(() => {
    cleanup();
    requestsStore.getState().reset();
});

describe('the method of a gRPC request (GrpcMethod)', () => {
    it('is not drawn for a request of another kind', () => {
        render(
            <GrpcMethod
                onChange={vi.fn()}
                request={{ ...grpcRequest(), kind: 'request' } as never}
                resource={GRPC_RESOURCE}
            />,
            { wrapper: AppProviders },
        );

        expect(screen.queryByRole('button')).toBeNull();
    });

    it('says which kinds open in Realtime, and writes the choice over the block', async () => {
        const request = grpcRequest();
        const onChange = vi.fn();

        requestsStore.setState({ requests: { [GRPC_RESOURCE]: request } });
        render(<GrpcMethod onChange={onChange} request={request} resource={GRPC_RESOURCE} />, {
            wrapper: AppProviders,
        });
        await openMenu();

        expect(screen.getByRole('menuitem', { name: /^Talk/ })).toHaveTextContent(
            'Opens in Mandor Realtime',
        );
        expect(screen.getByRole('menuitem', { name: /^Watch/ })).not.toHaveTextContent(
            'Opens in Mandor Realtime',
        );

        await act(async () => {
            fireEvent.click(screen.getByRole('menuitem', { name: /^Get/ }));
            await Promise.resolve();
        });

        expect(onChange).toHaveBeenCalledWith({
            grpc: { ...request.grpc, message: GET_ORDER.example, method: GET_ORDER.path },
        });
    });
});
