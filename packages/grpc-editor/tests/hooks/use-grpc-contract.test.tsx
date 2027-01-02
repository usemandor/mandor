import { success } from '@mandor/ipc';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useGrpcContract } from '../../src/hooks/useGrpcContract.js';
import {
    bumpGrpcDefinitions,
    grpcContractStore,
    type GrpcContractRead,
} from '../../src/lib/grpc-contract-store.js';
import { CONTRACT } from '../support/contract.js';
import { Providers } from '../support/providers.js';

const read = vi.fn<GrpcContractRead>();

function looking(fromDefinition: boolean, reader = () => read as GrpcContractRead | null) {
    return renderHook(
        () =>
            useGrpcContract({
                fromDefinition,
                holder: 'tab',
                place: 'place',
                reader,
                workspaceId: 'local',
            }),
        { wrapper: Providers },
    );
}

beforeEach(() => {
    read.mockReset().mockResolvedValue(success(CONTRACT));
    grpcContractStore.setState({ facts: {}, held: {}, revision: 0 });
});

afterEach(() => {
    cleanup();
});

describe('a contract as one tab looks at it (useGrpcContract)', () => {
    it('reads a definition as soon as it is looked at, and again when definitions change', async () => {
        const { result } = looking(true);

        await waitFor(() => {
            expect(result.current.facts.contract).toEqual(CONTRACT);
        });
        expect(read).toHaveBeenCalledTimes(1);

        await act(() => {
            bumpGrpcDefinitions();

            return Promise.resolve();
        });

        expect(read).toHaveBeenCalledTimes(2);
    });

    it('asks a server only when the person asks', async () => {
        const { result } = looking(false);

        expect(read).not.toHaveBeenCalled();
        await act(() => {
            result.current.ask();

            return Promise.resolve();
        });

        expect(result.current.facts.contract).toEqual(CONTRACT);
        expect(grpcContractStore.getState().held).toEqual({ tab: 'place' });
    });

    it('asks nothing while there is no one to ask', async () => {
        const { result } = looking(false, () => null);

        await act(() => {
            result.current.ask();

            return Promise.resolve();
        });

        expect(result.current.facts.loading).toBe(false);
        expect(grpcContractStore.getState().facts).toEqual({});
    });
});
