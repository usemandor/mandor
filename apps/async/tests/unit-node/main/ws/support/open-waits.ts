import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { NetworkFor, ReadSecretValue, SocketOpenRequest } from '@mandor/runner';
import { createEnvironment } from '@mandor/schema';
import { createWorkspace, writeEnvironment, writeRepoTree } from '@mandor/store-fs';

import type { SocketManager } from '../../../../../src/main/ws/socket-manager.js';
import { idleCalls } from './idle-calls.js';

/** A wait the open reaches and the test releases: `reached` says the open is parked there. */
export type Gate = { reached: Promise<void>; release: () => void; park: () => Promise<void> };

export function gate(): Gate {
    const parked = Promise.withResolvers<undefined>();
    const released = Promise.withResolvers<undefined>();

    return {
        reached: parked.promise.then(() => undefined),
        release: () => {
            released.resolve(undefined);
        },
        park: () => {
            parked.resolve(undefined);

            return released.promise.then(() => undefined);
        },
    };
}

export const URL_A = 'wss://a.example/socket';
export const URL_B = 'wss://b.example/socket';
/** An address the test refuses, as one a variable resolved to would be. */
export const URL_BAD = 'wss://bad.example/socket';

/** The waits an open has before the port: the network it reads and the secrets it resolves. */
export type OpenWaits = {
    /** What the port received, in order. */
    opens: SocketOpenRequest[];
    closes: string[];
    /** The open of a url parks in `networkFor` while its gate is here. */
    network: Map<string, Gate>;
    /** Every open that reads a secret parks while this is set. */
    secret: { gate: Gate | undefined };
    networkFor: NetworkFor;
    readSecret: ReadSecretValue;
    manager: SocketManager;
};

export function createOpenWaits(): OpenWaits {
    const waits: OpenWaits = {
        opens: [],
        closes: [],
        network: new Map(),
        secret: { gate: undefined },
        networkFor: async (url) => {
            await waits.network.get(url)?.park();

            return { tls: {} };
        },
        readSecret: async () => {
            await waits.secret.gate?.park();

            return 'tok';
        },
        manager: {
            open: (request) => {
                waits.opens.push(request);

                return Promise.resolve();
            },
            close: (request) => {
                waits.closes.push(request.connectionId);

                return Promise.resolve();
            },
            send: () => Promise.resolve(),
            retryNow: () => Promise.resolve(),
            checkLines: () => undefined,
            startOperation: () => Promise.resolve(undefined),
            subscribe: () => Promise.resolve(),
            unsubscribe: () => Promise.resolve(),
            rememberSubscription: () => undefined,
            acknowledge: () => Promise.resolve({ confirmed: true }),
            calls: idleCalls(),
            stopOperation: () => Promise.resolve(),
            disposeAll: () => undefined,
        },
    };

    return waits;
}

/** The refusal of an address, for the `assertUrl` of an open. */
export function assertUrlOf(value: string): URL {
    if (value === URL_BAD) {
        throw new Error('refused');
    }

    return new URL(value);
}

export function openRequest(url: string, environmentId: string | null = null) {
    return {
        transport: 'websocket',
        connectionId: 'echo',
        workspaceId: 'payments',
        environmentId,
        template: { url },
    };
}

/** A repo with the workspace and the environment (one secret) the opens of these tests name. */
export async function seedOpenRepo(): Promise<string> {
    const root = await mkdtemp(join(tmpdir(), 'mandor-open-race-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'async' });
    await writeEnvironment(
        root,
        'payments',
        createEnvironment({
            id: 'local',
            name: 'Local',
            variables: [{ name: 'token', value: '', enabled: true, secret: true }],
        }),
    );

    return root;
}

export async function removeOpenRepo(root: string): Promise<void> {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
}
