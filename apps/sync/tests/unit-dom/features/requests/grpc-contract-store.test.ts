import { failure, success } from '@mandor/ipc';
import { act, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import { changeGrpcDefinitions } from '../../../../src/renderer/features/requests/lib/change-grpc-definitions.js';
import {
    askGrpcContract,
    bumpGrpcDefinitions,
    grpcContractStore,
} from '../../../../src/renderer/features/requests/lib/grpc-contract-store.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import { CONTRACT, GRPC_RESOURCE, grpcRequest } from '../../support/grpc-fixtures.js';

const PLACE = 'place';

function facts() {
    return grpcContractStore.getState().facts[PLACE];
}

beforeEach(() => {
    vi.restoreAllMocks();
    requestsStore.getState().reset();
    requestsStore.setState({ requests: { [GRPC_RESOURCE]: grpcRequest() } });
    grpcContractStore.setState({ facts: {}, revision: 0 });
});

describe('the contracts read for gRPC requests (grpc-contract-store)', () => {
    it('files what came back under its place, asking once while it is being read', async () => {
        const ask = vi.spyOn(syncBridge.grpc, 'contract').mockResolvedValue(success(CONTRACT));

        askGrpcContract(PLACE, GRPC_RESOURCE);
        askGrpcContract(PLACE, GRPC_RESOURCE);

        expect(ask).toHaveBeenCalledTimes(1);
        expect(facts()?.loading).toBe(true);
        await waitFor(() => {
            expect(facts()).toMatchObject({ contract: CONTRACT, error: null, loading: false });
        });
    });

    it('keeps the last good contract when reading it again fails', async () => {
        const ask = vi.spyOn(syncBridge.grpc, 'contract').mockResolvedValue(success(CONTRACT));

        askGrpcContract(PLACE, GRPC_RESOURCE);
        await waitFor(() => {
            expect(facts()?.contract).toEqual(CONTRACT);
        });

        ask.mockResolvedValue(failure('grpc-contract', 'a.proto:3: broken'));
        askGrpcContract(PLACE, GRPC_RESOURCE);
        await waitFor(() => {
            expect(facts()).toMatchObject({
                contract: CONTRACT,
                detail: 'a.proto:3: broken',
                error: 'grpc-contract',
            });
        });
    });

    it('asks nothing for a request that is not loaded', () => {
        const ask = vi.spyOn(syncBridge.grpc, 'contract');

        requestsStore.getState().reset();
        askGrpcContract(PLACE, GRPC_RESOURCE);

        expect(ask).not.toHaveBeenCalled();
        expect(facts()).toBeUndefined();
    });

    it('says it failed when the question never came back', async () => {
        vi.spyOn(syncBridge.grpc, 'contract').mockRejectedValue(new Error('closed'));

        askGrpcContract(PLACE, GRPC_RESOURCE);

        await waitFor(() => {
            expect(facts()).toMatchObject({ error: 'unknown', loading: false });
        });
    });
});

describe('a change to the definitions (change-grpc-definitions)', () => {
    it('lets every reader know once it lands, and hands over what it made', async () => {
        const then = vi.fn();

        await act(async () => {
            changeGrpcDefinitions(Promise.resolve(success('orders')), vi.fn(), then);
        });

        expect(grpcContractStore.getState().revision).toBe(1);
        expect(then).toHaveBeenCalledWith('orders');
        bumpGrpcDefinitions();
        expect(grpcContractStore.getState().revision).toBe(2);
    });

    it('tells a failure by its code, with the place in the files when it is theirs', async () => {
        const fail = vi.fn();

        await act(async () => {
            changeGrpcDefinitions(Promise.resolve(failure('grpc-contract', 'a.proto:3')), fail);
            changeGrpcDefinitions(Promise.resolve(failure('unknown', 'stack')), fail);
        });

        expect(fail.mock.calls).toEqual([
            ['grpc-contract', 'a.proto:3'],
            ['unknown', undefined],
        ]);
        expect(grpcContractStore.getState().revision).toBe(0);
    });
});
