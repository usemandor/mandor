import { closeRepo, openRepo, spyIpc, type IpcSpy } from '@mandor/host/testing';
import { CHANNELS } from '@mandor/ipc';
import type { OpenedSocket } from '@mandor/runner';
import { SubscriptionError, WsClientError } from '@mandor/transport-async';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SubscriptionNames } from '../../../../src/main/ws/subscription-names.js';
import {
    subscribeOverSocket,
    unsubscribeOverSocket,
    type SubscriptionDeps,
} from '../../../../src/main/ws/subscription-sockets.js';
import { createTurns } from '../../../../src/main/ws/turns.js';
import { registerWsSubscriptionHandlers } from '../../../../src/main/ws/ws-subscription.handlers.js';
import { createOpenWaits, removeOpenRepo, seedOpenRepo } from './support/open-waits.js';

const ENTRY: OpenedSocket = {
    environmentId: null,
    transport: 'mqtt',
    workspaceId: 'payments',
    scripts: undefined,
    secretsOff: null,
    place: { root: '', repo: 'demo', readSecret: () => Promise.resolve(null) },
};
const ASK = {
    connectionId: 'broker',
    workspaceId: 'payments',
    subscription: { destination: 'home/{{missing}}', enabled: true },
};
const END = { connectionId: 'broker', workspaceId: 'payments', destination: 'home/{{missing}}' };

let root: string;
let asked: string[];
let owed: unknown[];
let refuse: Error | undefined;

function deps(opened = new Map([['broker', ENTRY]])): SubscriptionDeps {
    const answer = (what: string) => {
        asked.push(what);

        return refuse === undefined ? Promise.resolve() : Promise.reject(refuse);
    };

    const waits = createOpenWaits();

    return {
        manager: {
            ...waits.manager,
            subscribe: ({ destination }) => answer(`+${destination}`),
            unsubscribe: ({ destination }) => answer(`-${destination}`),
            rememberSubscription: (request) => {
                owed.push(request);
            },
        },
        opened,
        opening: new Map(),
        names: new SubscriptionNames(),
        turns: createTurns(),
        readSecret: waits.readSecret,
    };
}

beforeEach(async () => {
    root = await seedOpenRepo();
    openRepo(root);
    asked = [];
    owed = [];
    refuse = undefined;
});

afterEach(async () => {
    closeRepo();
    await removeOpenRepo(root);
});

describe('subscribing over a broker connection', () => {
    it('asks the port for the filter, and ends it by the words of the connection', async () => {
        const wired = deps();

        wired.names.opened('broker');

        await expect(subscribeOverSocket(wired, ASK)).resolves.toMatchObject({ ok: true });
        await expect(unsubscribeOverSocket(wired, END)).resolves.toMatchObject({ ok: true });
        expect(asked).toEqual(['+home/{{missing}}', '-home/{{missing}}']);
    });

    /** What a filter resolves to is read off the disk: the end of it must not get there first. */
    it('ends one switched off right after it was switched on', async () => {
        const wired = deps();

        wired.names.opened('broker');
        await Promise.all([subscribeOverSocket(wired, ASK), unsubscribeOverSocket(wired, END)]);

        expect(asked).toEqual(['+home/{{missing}}', '-home/{{missing}}']);
    });

    it('does not hold the end back while the broker is yet to answer', async () => {
        const wired = deps();
        const mute = Promise.withResolvers<undefined>();
        const { manager } = wired;

        wired.names.opened('broker');

        const on = subscribeOverSocket(
            {
                ...wired,
                manager: {
                    ...manager,
                    subscribe: async (request) => {
                        await manager.subscribe(request);
                        await mute.promise;
                    },
                },
            },
            ASK,
        );

        await unsubscribeOverSocket(wired, END);
        mute.resolve(undefined);
        await on;

        expect(asked).toEqual(['+home/{{missing}}', '-home/{{missing}}']);
    });

    it('owes the next line what a line that is away cannot be asked', async () => {
        refuse = new WsClientError('send', 'connecting');

        await expect(subscribeOverSocket(deps(), ASK)).resolves.toMatchObject({ ok: true });
        await expect(unsubscribeOverSocket(deps(), END)).resolves.toMatchObject({ ok: true });
        expect(owed).toHaveLength(2);
    });

    it('leaves a refusal of the broker to the timeline', async () => {
        refuse = new SubscriptionError('refused', 'Not authorized', 135);

        await expect(subscribeOverSocket(deps(), ASK)).resolves.toMatchObject({ ok: true });
    });

    it('says of a filter that cannot be written that it cannot', async () => {
        refuse = new SubscriptionError('invalid', 'a/#/b');

        await expect(subscribeOverSocket(deps(), ASK)).resolves.toMatchObject({
            ok: false,
            error: { code: 'subscription-invalid' },
        });
    });

    /** Its next open asks for whatever is switched on: there is nothing to report. */
    it('asks nothing of a connection that is not open, and calls it no failure', async () => {
        await expect(subscribeOverSocket(deps(new Map()), ASK)).resolves.toMatchObject({
            ok: true,
        });
        await expect(unsubscribeOverSocket(deps(new Map()), END)).resolves.toMatchObject({
            ok: true,
        });
        expect(asked).toEqual([]);
    });

    it.each([subscribeOverSocket, unsubscribeOverSocket])(
        'refuses a request off the contract',
        async (over) => {
            await expect(over(deps(), {})).resolves.toMatchObject({
                ok: false,
                error: { code: 'bad-request' },
            });
        },
    );
});

describe('a filter written with a variable that changes (SubscriptionNames)', () => {
    const LINE = { destination: 'home/{{room}}', enabled: true };
    const ON = { connectionId: 'broker', workspaceId: 'payments', subscription: LINE };
    const OFF = { connectionId: 'broker', workspaceId: 'payments', destination: LINE.destination };

    function varying(): { wired: SubscriptionDeps; set: Record<string, string> } {
        const set: Record<string, string> = { room: 'a' };
        const wired = { ...deps(), scriptVariables: { values: () => set } };

        wired.names.opened('broker');

        return { wired, set };
    }

    it('ends the filter that is held now, not the one the line had before', async () => {
        const { wired, set } = varying();

        await subscribeOverSocket(wired, ON);
        await unsubscribeOverSocket(wired, OFF);
        set['room'] = 'b';
        await subscribeOverSocket(wired, ON);
        await unsubscribeOverSocket(wired, OFF);

        expect(asked).toEqual(['+home/a', '-home/a', '+home/b', '-home/b']);
    });

    it('releases the filter a line no longer writes when it is asked again', async () => {
        const { wired, set } = varying();

        await subscribeOverSocket(wired, ON);
        set['room'] = 'b';
        await subscribeOverSocket(wired, ON);

        expect(asked).toEqual(['+home/a', '-home/a', '+home/b']);
    });

    it('forgets it on the next line when this one is away', async () => {
        const { wired, set } = varying();

        await subscribeOverSocket(wired, ON);
        set['room'] = 'b';
        refuse = new WsClientError('send', 'connecting');
        await subscribeOverSocket(wired, ON);

        expect(owed).toMatchObject([
            { destination: 'home/a' },
            { destination: 'home/b', subscription: { written: LINE.destination } },
        ]);
    });

    it('keeps a filter that another line still asks for, until the last one goes', async () => {
        const { wired } = varying();
        const plain = { destination: 'home/a', enabled: true };

        await subscribeOverSocket(wired, ON);
        await subscribeOverSocket(wired, { ...ON, subscription: plain });
        await unsubscribeOverSocket(wired, { ...OFF, destination: 'home/a' });

        expect(asked).toEqual(['+home/a', '+home/a']);

        await unsubscribeOverSocket(wired, OFF);

        expect(asked).toEqual(['+home/a', '+home/a', '-home/a']);
    });
});

describe('the channels of a broker connection', () => {
    let ipc: IpcSpy;

    it('answers the two of them until they are removed', async () => {
        ipc = spyIpc();

        const remove = registerWsSubscriptionHandlers(ipc, deps(new Map()));

        await expect(ipc.call(CHANNELS.wsUnsubscribe, END)).resolves.toMatchObject({ ok: true });
        await expect(ipc.call(CHANNELS.wsSubscribe, ASK)).resolves.toMatchObject({ ok: true });

        remove();

        expect(() => ipc.call(CHANNELS.wsSubscribe, ASK)).toThrow();
    });
});
