// What a call of gRPC is asked with, over a real repo and a port that only takes note.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { closeRepo, openRepo } from '@mandor/host/testing';
import type { ChannelContracts, OpenedSocket } from '@mandor/runner';
import { createEnvironment } from '@mandor/schema';
import { createWorkspace, writeEnvironment, writeRepoTree } from '@mandor/store-fs';
import { OperationError } from '@mandor/transport-async';
import { afterEach, beforeEach, vi } from 'vitest';

import { ECHO } from '../../../../../../../packages/grpc/tests/support/echo-contract.js';
import type { CallDeps } from '../../../../../src/main/ws/call-sockets.js';
import { createCallTurns } from '../../../../../src/main/ws/call-turns.js';
import type { SocketManager } from '../../../../../src/main/ws/socket-manager.js';

type Calls = SocketManager['calls'];

export const repo = { root: '' };

/** A fresh repo, open, for each test of the file that calls this. */
export function useCallRepo(): void {
    beforeEach(async () => {
        repo.root = await mkdtemp(join(tmpdir(), 'mandor-calls-'));

        const who = { name: 'who', value: 'world', enabled: true, secret: false };
        const local = createEnvironment({ id: 'local', name: 'Local', variables: [who] });

        await writeRepoTree(repo.root, 'Demo');
        await createWorkspace(repo.root, { id: 'payments', name: 'Payments', kind: 'async' });
        await writeEnvironment(repo.root, 'payments', local);
        openRepo(repo.root);
    });

    afterEach(async () => {
        closeRepo();
        await rm(repo.root, { recursive: true, maxRetries: 10, force: true });
    });
}

function callsDouble() {
    return {
        // No channel can be made by hand: asking for one shows up as its refusal.
        channel: vi.fn<Calls['channel']>(() => {
            throw new OperationError('connection-not-grpc');
        }),
        start: vi.fn<Calls['start']>(() => Promise.resolve()),
        send: vi.fn<Calls['send']>(() => Promise.resolve()),
        end: vi.fn<Calls['end']>(() => Promise.resolve()),
        cancel: vi.fn<Calls['cancel']>(() => Promise.resolve()),
    };
}

function portOf(calls: Calls): SocketManager {
    return {
        calls,
        open: vi.fn<SocketManager['open']>(),
        send: vi.fn<SocketManager['send']>(),
        close: vi.fn<SocketManager['close']>(),
        retryNow: vi.fn<SocketManager['retryNow']>(),
        checkLines: vi.fn<SocketManager['checkLines']>(),
        startOperation: vi.fn<SocketManager['startOperation']>(),
        stopOperation: vi.fn<SocketManager['stopOperation']>(),
        subscribe: vi.fn<SocketManager['subscribe']>(),
        unsubscribe: vi.fn<SocketManager['unsubscribe']>(),
        rememberSubscription: vi.fn<SocketManager['rememberSubscription']>(),
        acknowledge: vi.fn<SocketManager['acknowledge']>(),
        disposeAll: vi.fn<SocketManager['disposeAll']>(),
    };
}

export function socketOf(): OpenedSocket {
    return {
        environmentId: 'local',
        transport: 'grpc',
        workspaceId: 'payments',
        scripts: undefined,
        secretsOff: null,
        place: { root: repo.root, repo: 'demo', readSecret: () => Promise.resolve(null) },
    };
}

/** One connection, `service`, open; its contract is the echo one, wherever it is read from. */
export function callDeps() {
    const calls = callsDouble();
    const found = () => Promise.resolve({ contract: ECHO, missing: [] });
    const contracts = {
        read: vi.fn<ChannelContracts['read']>(found),
        of: vi.fn<ChannelContracts['of']>(found),
    };
    const deps: CallDeps = {
        manager: portOf(calls),
        opened: new Map([['service', socketOf()]]),
        readSecret: () => Promise.resolve(null),
        contracts,
        turns: createCallTurns(),
    };

    return { deps, calls, contracts };
}
