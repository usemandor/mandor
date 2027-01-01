import { failure, success } from '@mandor/ipc';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import { useGrpcContract } from '../../../../src/renderer/features/requests/hooks/useGrpcContract.js';
import { useGrpcDefinitions } from '../../../../src/renderer/features/requests/hooks/useGrpcDefinitions.js';
import {
    bumpGrpcDefinitions,
    grpcContractStore,
} from '../../../../src/renderer/features/requests/lib/grpc-contract-store.js';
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

describe('the contract of a gRPC request (useGrpcContract)', () => {
    it('reads a definition as soon as it is looked at, and again when definitions change', async () => {
        const ask = vi.spyOn(syncBridge.grpc, 'contract').mockResolvedValue(success(CONTRACT));
        const { result } = renderHook(() => useGrpcContract(GRPC_RESOURCE, FROM_DEFINITION), {
            wrapper: AppProviders,
        });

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

        const { result } = renderHook(() => useGrpcContract(GRPC_RESOURCE, FROM_SERVER), {
            wrapper: AppProviders,
        });

        expect(ask).not.toHaveBeenCalled();
        await act(() => {
            result.current.ask();

            return Promise.resolve();
        });
        expect(result.current.facts.contract).toEqual(CONTRACT);
    });
});

describe('the definitions of a workspace (useGrpcDefinitions)', () => {
    it('lists them, and lists them again when they change', async () => {
        const list = vi
            .spyOn(syncBridge.grpc, 'definitions')
            .mockResolvedValue(success([{ id: 'orders', name: 'Orders' }]));
        const { result } = renderHook(() => useGrpcDefinitions('local'), {
            wrapper: AppProviders,
        });

        await waitFor(() => {
            expect(result.current).toEqual([{ id: 'orders', name: 'Orders' }]);
        });

        list.mockResolvedValue(success([]));
        await act(() => {
            bumpGrpcDefinitions();

            return Promise.resolve();
        });

        expect(result.current).toEqual([]);
    });

    it('keeps the list it had and says why when listing fails', async () => {
        const notify = vi.fn();

        vi.spyOn(syncBridge.grpc, 'definitions').mockResolvedValue(failure('unknown', 'boom'));

        const { result } = renderHook(() => useGrpcDefinitions('local'), {
            wrapper: ({ children }) => <AppProviders onNotify={notify}>{children}</AppProviders>,
        });

        await waitFor(() => {
            expect(notify).toHaveBeenCalledTimes(1);
        });
        expect(result.current).toEqual([]);
    });
});
