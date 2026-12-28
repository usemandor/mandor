import { failure, success, type Result } from '@mandor/ipc';
import type { FakeBridge } from '@mandor/ipc/testing';
import {
    CONNECTION_TRANSPORTS,
    createConnection as createSchemaConnection,
    type Connection,
} from '@mandor/schema';
import { selectTabs, shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { connectionsStore } from '../../../../src/renderer/features/connections/connections-store.js';
import { startConnection } from '../../../../src/renderer/features/connections/lib/start-connection.js';

const SCOPE = { workspaceId: 'events' };

function start(notify = vi.fn()) {
    return startConnection({
        name: 'New connection',
        notify,
        scope: SCOPE,
        transport: 'websocket',
    });
}

function names(): string[] {
    return connectionsStore.getState().connections.map((connection) => connection.name);
}

/** A main that answers each making only when the test says so. */
function heldMain() {
    const fakeBridge = window.mandor as FakeBridge;
    const real = fakeBridge.connection.create.bind(fakeBridge.connection);
    const answers: ((taken: boolean) => void)[] = [];
    const made: Connection[] = [];

    vi.spyOn(fakeBridge.connection, 'list').mockImplementation(() =>
        Promise.resolve(success([...made])),
    );
    vi.spyOn(fakeBridge.connection, 'create').mockImplementation((request) => {
        const { promise, resolve } = Promise.withResolvers<boolean>();

        answers.push(resolve);

        return promise.then(async (taken): Promise<Result<Connection>> => {
            if (!taken) {
                return failure('fs-write', 'busy');
            }

            const result = await real(request);

            made.push(
                createSchemaConnection({
                    id: request.id ?? request.name,
                    name: request.name,
                    transport: request.transport ?? 'websocket',
                    url: request.url,
                }),
            );

            return result;
        });
    });

    return async (at: number, taken = true) => {
        await vi.waitFor(() => {
            expect(answers.length).toBeGreaterThan(at);
        });
        answers[at]?.(taken);
    };
}

function seedWindow(): void {
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
}

beforeEach(() => {
    vi.restoreAllMocks();
    connectionsStore.getState().reset();
    seedWindow();
});

describe('starting a connection', () => {
    it('creates a websocket connection with an empty url and opens its tab', async () => {
        const fakeBridge = window.mandor as FakeBridge;
        const create = vi.spyOn(fakeBridge.connection, 'create');

        await startConnection({
            name: 'New connection',
            notify: () => undefined,
            scope: SCOPE,
            transport: 'websocket',
        });

        const [born] = connectionsStore.getState().connections;
        const id = born?.id;

        expect(create).toHaveBeenCalledWith({
            id,
            name: 'New connection',
            transport: 'websocket',
            url: '',
            workspaceId: 'events',
        });
        expect(selectTabs(shellStore.getState())).toEqual([
            {
                id,
                kind: 'connection',
                resource: `mandor://local-apis/events/connection/${String(id)}`,
            },
        ]);
    });

    it.each(CONNECTION_TRANSPORTS)(
        'creates a %s connection when that is the one chosen',
        async (transport) => {
            const fakeBridge = window.mandor as FakeBridge;
            const create = vi.spyOn(fakeBridge.connection, 'create');

            await startConnection({
                name: 'New connection',
                notify: () => undefined,
                scope: SCOPE,
                transport,
            });

            expect(create).toHaveBeenCalledWith(expect.objectContaining({ transport, url: '' }));
        },
    );

    it('leaves the row of the new connection as it is, the work going on in its tab', async () => {
        await startConnection({
            name: 'New connection',
            notify: () => undefined,
            scope: SCOPE,
            transport: 'websocket',
        });

        expect(connectionsStore.getState().renaming).toBeNull();
    });

    it('numbers the word when another connection already wears it', async () => {
        const fakeBridge = window.mandor as FakeBridge;
        const create = vi.spyOn(fakeBridge.connection, 'create');

        connectionsStore.getState().upsertConnection({
            id: 'new-connection',
            name: 'New connection',
            transport: 'websocket',
            url: 'ws://localhost:3000',
            headers: [],
            environmentId: null,
        });
        await startConnection({
            name: 'New connection',
            notify: () => undefined,
            scope: SCOPE,
            transport: 'websocket',
        });

        expect(create).toHaveBeenCalledWith(expect.objectContaining({ name: 'New connection 2' }));
    });

    it('numbers a second click past the first, asked before main answered it', async () => {
        const fakeBridge = window.mandor as FakeBridge;
        const create = vi.spyOn(fakeBridge.connection, 'create');
        const click = () =>
            startConnection({
                name: 'New connection',
                notify: () => undefined,
                scope: SCOPE,
                transport: 'websocket',
            });

        await Promise.all([click(), click()]);

        expect(create.mock.calls.map(([request]) => request.name)).toEqual([
            'New connection',
            'New connection 2',
        ]);
    });

    it('is on the list and in its tab before main answers', async () => {
        const answer = heldMain();
        const made = start();

        expect(names()).toEqual(['New connection']);
        expect(selectTabs(shellStore.getState())).toHaveLength(1);

        await answer(0);

        await expect(made).resolves.toMatchObject({ name: 'New connection' });
        expect(names()).toEqual(['New connection']);
        expect(connectionsStore.getState().pending).toEqual([]);
    });

    it('takes five clicks at once', async () => {
        const answer = heldMain();
        const made = [1, 2, 3, 4, 5].map(() => start());

        expect(names()).toHaveLength(5);

        for (const at of [0, 1, 2, 3, 4]) {
            await answer(at);
        }

        await Promise.all(made);

        expect(names()).toEqual([
            'New connection',
            'New connection 2',
            'New connection 3',
            'New connection 4',
            'New connection 5',
        ]);
    });

    it('takes back the row and the tab when refused, and hands back a name typed since', async () => {
        const answer = heldMain();
        const notify = vi.fn();
        const made = start(notify);
        const [born] = connectionsStore.getState().connections;

        if (born !== undefined) {
            connectionsStore.getState().upsertConnection({ ...born, name: 'Ticker' });
        }

        await answer(0, false);

        await expect(made).resolves.toBeNull();
        expect(names()).toEqual([]);
        expect(selectTabs(shellStore.getState())).toEqual([]);
        expect(notify).toHaveBeenCalledExactlyOnceWith('fs-write', 'Ticker');
    });

    it('puts nothing on the list of the workspace the window moved to', async () => {
        const answer = heldMain();
        const made = start();

        shellStore.setState({ activeWorkspaceId: 'other' });
        connectionsStore.getState().dropList();

        await answer(0);
        await made;

        expect(names()).toEqual([]);
        expect(connectionsStore.getState().renaming).toBeNull();
    });

    it('says nothing when there is no workspace to write in', async () => {
        const fakeBridge = window.mandor as FakeBridge;
        const create = vi.spyOn(fakeBridge.connection, 'create');
        const notify = vi.fn();

        await startConnection({
            name: 'New connection',
            notify,
            scope: null,
            transport: 'websocket',
        });

        expect(create).not.toHaveBeenCalled();
        expect(notify).not.toHaveBeenCalled();
    });

    it('names the failure when main refuses to write the connection', async () => {
        const fakeBridge = window.mandor as FakeBridge;

        vi.spyOn(fakeBridge.connection, 'create').mockResolvedValue({
            ok: false,
            error: { code: 'fs-write', message: 'busy' },
        });
        const notify = vi.fn();

        await startConnection({
            name: 'New connection',
            notify,
            scope: SCOPE,
            transport: 'websocket',
        });

        expect(notify).toHaveBeenCalledWith('fs-write', undefined);
        expect(connectionsStore.getState().renaming).toBeNull();
    });
});
