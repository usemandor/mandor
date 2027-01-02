import { failure, success } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useGrpcDefinitions } from '../../src/hooks/useGrpcDefinitions.js';
import { bumpGrpcDefinitions, grpcContractStore } from '../../src/lib/grpc-contract-store.js';
import { Providers } from '../support/providers.js';

beforeEach(() => {
    vi.restoreAllMocks();
    grpcContractStore.setState({ facts: {}, held: {}, revision: 0 });
});

afterEach(() => {
    cleanup();
});

describe('the definitions of a workspace (useGrpcDefinitions)', () => {
    it('lists them, and lists them again when they change', async () => {
        const list = vi
            .spyOn(bridge.grpc, 'definitions')
            .mockResolvedValue(success([{ id: 'orders', name: 'Orders' }]));
        const { result } = renderHook(() => useGrpcDefinitions('local'), {
            wrapper: Providers,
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

        vi.spyOn(bridge.grpc, 'definitions').mockResolvedValue(failure('unknown', 'boom'));

        const { result } = renderHook(() => useGrpcDefinitions('local'), {
            wrapper: ({ children }) => <Providers onNotify={notify}>{children}</Providers>,
        });

        await waitFor(() => {
            expect(notify).toHaveBeenCalledTimes(1);
        });
        expect(result.current).toEqual([]);
    });
});
