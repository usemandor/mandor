import { failure, success } from '@mandor/ipc';
import { act, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { changeGrpcDefinitions } from '../../src/lib/change-grpc-definitions.js';
import {
    askGrpcContract,
    bumpGrpcDefinitions,
    grpcContractStore,
    releaseGrpcContracts,
    type GrpcContractRead,
} from '../../src/lib/grpc-contract-store.js';
import { CONTRACT } from '../support/contract.js';

const PLACE = 'place';

function facts() {
    return grpcContractStore.getState().facts[PLACE];
}

function reading() {
    return vi.fn<GrpcContractRead>().mockResolvedValue(success(CONTRACT));
}

beforeEach(() => {
    vi.restoreAllMocks();
    grpcContractStore.setState({ facts: {}, held: {}, revision: 0 });
});

describe('the contracts read (grpc-contract-store)', () => {
    it('files what came back under its place, asking once while it is being read', async () => {
        const read = reading();

        askGrpcContract(PLACE, 'tab', read);
        askGrpcContract(PLACE, 'tab', read);

        expect(read).toHaveBeenCalledTimes(1);
        expect(facts()?.loading).toBe(true);
        await waitFor(() => {
            expect(facts()).toMatchObject({ contract: CONTRACT, error: null, loading: false });
        });
    });

    it('keeps the last good contract when reading it again fails', async () => {
        const read = reading();

        askGrpcContract(PLACE, 'tab', read);
        await waitFor(() => {
            expect(facts()?.contract).toEqual(CONTRACT);
        });

        read.mockResolvedValue(failure('grpc-contract', 'a.proto:3: broken'));
        askGrpcContract(PLACE, 'tab', read);
        await waitFor(() => {
            expect(facts()).toMatchObject({
                contract: CONTRACT,
                detail: 'a.proto:3: broken',
                error: 'grpc-contract',
            });
        });
    });

    it('says it failed when the question never came back', async () => {
        askGrpcContract(PLACE, 'tab', () => Promise.reject(new Error('closed')));

        await waitFor(() => {
            expect(facts()).toMatchObject({ error: 'unknown', loading: false });
        });
    });
});

/** So many tabs open at once, each reading a place of its own. */
async function opened(count: number): Promise<string[]> {
    const holders = Array.from({ length: count }, (_, index) => `tab ${String(index)}`);

    await act(async () => {
        holders.forEach((holder, index) => {
            askGrpcContract(`place ${String(index)}`, holder, reading());
        });
        await Promise.resolve();
    });

    return holders;
}

function places(): string[] {
    return Object.keys(grpcContractStore.getState().facts);
}

function release(closed: readonly string[]): void {
    releaseGrpcContracts((holder) => !closed.includes(holder));
}

describe('what the contracts cost in memory', () => {
    it('keeps the contract of everything open, however many there are', async () => {
        await opened(9);

        expect(places()).toHaveLength(9);
    });

    it('lets go of those of what closed but for the last few', async () => {
        const [first = '', ...others] = await opened(9);

        release(others);

        expect(places()).toHaveLength(5);
        expect(places()).toContain('place 0');
        expect(places()).not.toContain('place 1');

        release([...others, first]);

        expect(places()).toHaveLength(4);
    });

    it('keeps but the last few of the places one tab pointed at', async () => {
        for (let index = 0; index < 9; index += 1) {
            await act(async () => {
                askGrpcContract(`server ${String(index)}`, 'tab', reading());
                await Promise.resolve();
            });
        }

        expect(places()).toEqual([4, 5, 6, 7, 8].map((index) => `server ${String(index)}`));
    });
});

describe('two readings of one place', () => {
    it('drops the answer of the one the definitions outran', async () => {
        const first = Promise.withResolvers<Awaited<ReturnType<GrpcContractRead>>>();
        const newer = { ...CONTRACT, services: [] };

        askGrpcContract(PLACE, 'tab', () => first.promise);
        bumpGrpcDefinitions();
        await act(async () => {
            askGrpcContract(PLACE, 'tab', () => Promise.resolve(success(newer)));
            await Promise.resolve();
        });
        await act(async () => {
            first.resolve(success(CONTRACT));
            await Promise.resolve();
        });

        expect(facts()).toMatchObject({ contract: newer, loading: false });
    });
});

describe('a change to the definitions (change-grpc-definitions)', () => {
    it('lets every reader know once it lands, and hands over what it made', async () => {
        const then = vi.fn();

        await act(async () => {
            changeGrpcDefinitions(Promise.resolve(success('orders')), vi.fn(), then);
            await Promise.resolve();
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
            await Promise.resolve();
        });

        expect(fail.mock.calls).toEqual([
            ['grpc-contract', 'a.proto:3'],
            ['unknown', undefined],
        ]);
        expect(grpcContractStore.getState().revision).toBe(0);
    });
});
