import { envStore } from '@mandor/env';
import { failure, success } from '@mandor/ipc';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../../src/renderer/features/connections/index.js';
import {
    dialedTargetOf,
    elsewhereOf,
} from '../../../../../src/renderer/features/connections/lib/dialed-target.js';
import { openSocket } from '../../../../../src/renderer/features/connections/lib/open-socket.js';

import { fakeConnection } from '../support/fake-connections.js';

const SCOPE = { workspaceId: 'events' };
const SCRIPTS = { onBeforeConnect: { source: 'mandor.variables.set("t", "1");' } };

beforeEach(() => {
    vi.restoreAllMocks();
    connectionsStore.getState().reset();
    envStore.getState().reset();
});

afterEach(() => {
    connectionsStore.getState().reset();
    envStore.getState().reset();
});

/** The window chose one for the workspace of the connections. */
function windowChose(environmentId: string): void {
    envStore.setState({ activeEnvironmentIds: { events: environmentId } });
}

describe('asking main to open a socket', () => {
    /** The person asked for it: the network returning must not ask a second time. */
    it('takes the mark that the connection would open again by itself', async () => {
        connectionsStore.getState().setRevivable('alpha', true);

        await openSocket(fakeConnection('alpha', 'Gateway'), SCOPE);

        expect(connectionsStore.getState().revivable).toEqual({});
    });

    it('dials an address typed with no scheme, without waiting for the field to be left', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');

        await openSocket({ ...fakeConnection('alpha', 'Gateway'), url: 'localhost:2' }, SCOPE);

        expect(open.mock.calls[0]?.[0]).toMatchObject({ template: { url: 'ws://localhost:2' } });
    });

    it('hands main the scripts of the connection, as they are now', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');

        await openSocket({ ...fakeConnection('alpha', 'Gateway'), scripts: SCRIPTS }, SCOPE);

        expect(open.mock.calls[0]?.[0]).toMatchObject({ connectionId: 'alpha', scripts: SCRIPTS });
    });

    it('hands main the graphql group as the person wrote it, and nothing when there is none', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');
        const graphql = {
            connectionParams: '{ "token": "{{token}}" }',
            protocol: 'graphql-ws',
        } as const;

        await openSocket({ ...fakeConnection('alpha', 'Gateway'), graphql }, SCOPE);
        await openSocket(fakeConnection('alpha', 'Gateway'), SCOPE);

        expect(open.mock.calls[0]?.[0]).toMatchObject({ graphql });
        expect(open.mock.calls[1]?.[0]).not.toHaveProperty('graphql');
    });

    it('dials past the scripts only when the open says so', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');
        const connection = { ...fakeConnection('alpha', 'Gateway'), scripts: SCRIPTS };

        await openSocket(connection, SCOPE, { skipScripts: true });
        await openSocket(connection, SCOPE);

        expect(open.mock.calls[0]?.[0]).toMatchObject({ scripts: SCRIPTS, skipScripts: true });
        expect(open.mock.calls[1]?.[0]).not.toHaveProperty('skipScripts');
    });

    it('sends no scripts when the connection has none', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');

        await openSocket(fakeConnection('alpha', 'Gateway'), SCOPE);

        expect(open.mock.calls[0]?.[0]).not.toHaveProperty('scripts');
    });

    /** The person closed it or opened it again while its script ran: nothing failed. */
    it('says no and paints no failure when the open was cancelled', async () => {
        vi.spyOn(asyncBridge.ws, 'open').mockResolvedValue(
            failure('ws-open-cancelled', 'cancelled'),
        );

        await expect(openSocket(fakeConnection('alpha', 'Gateway'), SCOPE)).resolves.toBe(false);
        expect(connectionsStore.getState().faults['alpha']).toBeUndefined();
    });

    it('paints the failure of a script that kept the socket from opening', async () => {
        vi.spyOn(asyncBridge.ws, 'open').mockResolvedValue(
            failure('script-failed', 'connection alpha: boom'),
        );

        await expect(openSocket(fakeConnection('alpha', 'Gateway'), SCOPE)).resolves.toBe(false);
        expect(connectionsStore.getState().faults['alpha']).toMatchObject({
            code: 'script-failed',
            message: 'connection alpha: boom',
        });
    });

    /** The pushes of state arrive while main still waits on the script: the bar reads it with them. */
    it('leaves what it dialed before main answers, for the pushes that arrive meanwhile', async () => {
        const connection = fakeConnection('alpha', 'Gateway');
        const seen = Promise.withResolvers<unknown>();

        vi.spyOn(asyncBridge.ws, 'open').mockImplementation(() => {
            seen.resolve(connectionsStore.getState().dialed['alpha']);

            return Promise.resolve(success({}));
        });
        await openSocket(connection, SCOPE);

        await expect(seen.promise).resolves.toEqual(dialedTargetOf(connection, null));
        expect(connectionsStore.getState().dialed['alpha']).toEqual(
            dialedTargetOf(connection, null),
        );
    });

    it('forgets it when the open failed, and keeps it when the open was cancelled', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');
        const connection = fakeConnection('alpha', 'Gateway');

        open.mockResolvedValueOnce(failure('ws-open-cancelled', 'cancelled'));
        await openSocket(connection, SCOPE);

        expect(connectionsStore.getState().dialed['alpha']).toEqual(
            dialedTargetOf(connection, null),
        );

        open.mockResolvedValueOnce(failure('ws-open-failed', 'refused'));
        await openSocket(connection, SCOPE);

        expect(connectionsStore.getState().dialed).toEqual({});
    });
});

describe('the environment a socket is opened with', () => {
    it('is the one of the window for a connection that pinned none', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');

        windowChose('dev');
        await openSocket(fakeConnection('alpha', 'Gateway'), SCOPE);
        await openSocket({ ...fakeConnection('beta', 'Billing'), environmentId: 'prod' }, SCOPE);

        expect(open.mock.calls[0]?.[0]).toMatchObject({ environmentId: 'dev' });
        expect(open.mock.calls[1]?.[0]).toMatchObject({ environmentId: 'prod' });
        expect(connectionsStore.getState().dialed['alpha']?.environmentId).toBe('dev');
    });

    /** Changing the window never cuts a socket: the bar says where it was dialed, and offers. */
    it('stays the dialed one while the window moves, and the connection is said to be elsewhere', async () => {
        const close = vi.spyOn(asyncBridge.ws, 'close');
        const connection = fakeConnection('alpha', 'Gateway');

        windowChose('dev');
        await openSocket(connection, SCOPE);
        windowChose('prod');

        const dialed = connectionsStore.getState().dialed['alpha'];

        expect(dialed?.environmentId).toBe('dev');
        expect(dialed && elsewhereOf(dialed, connection, 'prod')?.changes).toEqual(['address']);
        expect(close).not.toHaveBeenCalled();
    });
});
