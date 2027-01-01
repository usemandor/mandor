import type { ActivityRecord, WsActivityPush } from '@mandor/ipc';
import { beforeEach, describe, expect, it } from 'vitest';

import { heardOf } from '../../../../src/renderer/features/connections/lib/heard-broker.js';
import { liveBrokerStore } from '../../../../src/renderer/features/connections/live-broker-store.js';

const CONNECTED: ActivityRecord = {
    at: 1,
    broker: { clientId: 'auto-1', keepaliveSeconds: 60, kind: 'connected', sessionPresent: false },
    data: '',
    direction: 'in',
};

function push(part: Partial<WsActivityPush>): WsActivityPush {
    return { connectionId: 'plant', environmentId: null, records: [], ...part };
}

function held() {
    return liveBrokerStore.getState().byConnection['plant'];
}

describe('what a broker has said of a connection (liveBrokerStore, heardOf)', () => {
    beforeEach(() => {
        liveBrokerStore.getState().reset();
    });

    it('keeps the client id it was given and what became of each filter', () => {
        liveBrokerStore.getState().hear(push({ records: [CONNECTED] }));
        liveBrokerStore.getState().hear(
            push({
                subscriptions: [
                    { destination: 'a', filter: 'a', outcome: 'subscribed', qos: 1 },
                    { destination: 'b', filter: 'b', outcome: 'refused' },
                ],
            }),
        );
        liveBrokerStore.getState().hear(
            push({
                subscriptions: [{ destination: 'b', filter: 'b', outcome: 'unsubscribed' }],
            }),
        );

        expect(held()?.clientId).toBe('auto-1');
        expect(Object.keys(held()?.subscriptions ?? {})).toEqual(['a']);
    });

    it('forgets what was granted when the socket goes, and keeps the client id', () => {
        liveBrokerStore.getState().hear(
            push({
                records: [CONNECTED],
                subscriptions: [{ destination: 'a', filter: 'a', outcome: 'subscribed' }],
            }),
        );
        liveBrokerStore.getState().forgetSubscriptions('plant');

        expect(held()).toEqual({ clientId: 'auto-1', filters: { a: 'a' }, subscriptions: {} });
    });

    it('answers the same value for a batch that says nothing of a broker', () => {
        const before = { subscriptions: {} };

        expect(heardOf(before, push({}))).toBe(before);
        expect(heardOf(undefined, push({}))).toBeUndefined();
    });
});
