import { bumpGrpcDefinitions, grpcContractStore } from '@mandor/grpc-editor';
import { success } from '@mandor/ipc';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import { useRequestGrpcContract } from '../../../../src/renderer/features/requests/hooks/useRequestGrpcContract.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import { AppProviders } from '../../support/app-providers.js';
import { CONTRACT, GRPC_RESOURCE, grpcRequest } from '../../support/grpc-fixtures.js';

const FROM_DEFINITION = grpcRequest();
const FROM_SERVER = grpcRequest({ definition: undefined });

beforeEach(() => {
    vi.restoreAllMocks();
    requestsStore.setState({ requests: { [GRPC_RESOURCE]: FROM_DEFINITION } });
    grpcContractStore.setState({ facts: {}, revision: 0 });
});

afterEach(() => {
    cleanup();
    requestsStore.getState().reset();
});

describe('the contract of a gRPC request (useRequestGrpcContract)', () => {
    it('reads a definition as soon as it is looked at, and again when definitions change', async () => {
        const ask = vi.spyOn(syncBridge.grpc, 'contract').mockResolvedValue(success(CONTRACT));
        const { result } = renderHook(
            () => useRequestGrpcContract(GRPC_RESOURCE, FROM_DEFINITION),
            {
                wrapper: AppProviders,
            },
        );

        await waitFor(() => {
            expect(result.current.facts.contract).toEqual(CONTRACT);
        });
        expect(ask).toHaveBeenCalledTimes(1);

        await act(() => {
            bumpGrpcDefinitions();

            return Promise.resolve();
        });

        expect(ask).toHaveBeenCalledTimes(2);
    });

    it('asks a server only when the person asks', async () => {
        const ask = vi.spyOn(syncBridge.grpc, 'contract').mockResolvedValue(success(CONTRACT));

        requestsStore.setState({ requests: { [GRPC_RESOURCE]: FROM_SERVER } });

        const { result } = renderHook(() => useRequestGrpcContract(GRPC_RESOURCE, FROM_SERVER), {
            wrapper: AppProviders,
        });

        expect(ask).not.toHaveBeenCalled();
        await act(() => {
            result.current.ask();

            return Promise.resolve();
        });
        expect(result.current.facts.contract).toEqual(CONTRACT);
    });

    it('asks nothing for a request that is not loaded', async () => {
        const ask = vi.spyOn(syncBridge.grpc, 'contract');

        requestsStore.getState().reset();

        const { result } = renderHook(() => useRequestGrpcContract(GRPC_RESOURCE, FROM_SERVER), {
            wrapper: AppProviders,
        });

        await act(() => {
            result.current.ask();

            return Promise.resolve();
        });

        expect(ask).not.toHaveBeenCalled();
    });

    it('forgets what a closed tab was reading', () => {
        renderHook(() => useRequestGrpcContract(GRPC_RESOURCE, FROM_SERVER), {
            wrapper: AppProviders,
        });

        expect(Object.keys(grpcContractStore.getState().held)).toEqual([GRPC_RESOURCE]);
        cleanup();
        requestsStore.getState().forget(GRPC_RESOURCE);

        expect(grpcContractStore.getState().held).toEqual({});
    });
});
