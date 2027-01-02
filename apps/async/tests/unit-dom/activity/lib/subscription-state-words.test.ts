import { useMessages } from '@mandor/i18n';
import type { WsState, WsSubscriptionState } from '@mandor/ipc';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import {
    type AskedLine,
    subscriptionStateWords,
} from '../../../../src/renderer/activity/lib/subscription-state-words.js';
import { AppProviders } from '../../support/app-providers.js';

let labels: Parameters<typeof subscriptionStateWords>[1];

beforeEach(() => {
    const { result } = renderHook(() => useMessages('connections'), { wrapper: AppProviders });

    labels = result.current;
});

function line(how: Partial<AskedLine> = {}): AskedLine {
    return {
        entry: { destination: 'a/#', enabled: true },
        socket: 'open',
        state: undefined,
        transport: 'mqtt',
        ...how,
    };
}

function answered(
    outcome: WsSubscriptionState['outcome'],
    how: Partial<WsSubscriptionState> = {},
): WsSubscriptionState {
    return { destination: 'a/#', filter: 'a/#', outcome, ...how };
}

function words(how: Partial<AskedLine>): string {
    return subscriptionStateWords(line(how), labels);
}

describe('what one subscription stands at (subscriptionStateWords)', () => {
    it.each<[WsState, boolean]>([
        ['connecting', true],
        ['open', true],
        ['reconnecting', true],
        ['idle', false],
        ['closing', false],
        ['closed', false],
        ['error', false],
    ])('counts one switched on as asked while its socket is %s: %s', (socket, asked) => {
        expect(words({ socket })).toBe(asked ? labels('subscriptionAsked') : '');
    });

    it('says nothing of one switched off that no broker answered', () => {
        expect(words({ entry: { destination: 'a/#', enabled: false } })).toBe('');
    });

    it('says a refusal with its reason, and alone when the broker gave none', () => {
        const refused = labels('subscriptionRefused');

        expect(words({ state: answered('refused', { reason: 'Not authorized' }) })).toBe(
            `${refused}: Not authorized`,
        );
        expect(words({ state: answered('refused') })).toBe(refused);
    });

    it('says what MQTT granted as a QoS, and QoS 0 when it said none', () => {
        expect(words({ state: answered('subscribed', { qos: 2 }) })).toBe('QoS 2');
        expect(words({ state: answered('subscribed') })).toBe('QoS 0');
    });

    it('says what STOMP was asked for as the answers it takes', () => {
        const state = answered('subscribed');
        const entry = { destination: '/queue/a', enabled: true };
        const acked = { ...entry, stomp: { ack: 'client' as const } };

        expect(words({ transport: 'stomp', entry, state })).toBe('auto');
        expect(words({ transport: 'stomp', entry: acked, state })).toBe('client');
    });

    it.each([
        ['unconfirmed', 'subscriptionUnconfirmed'],
        ['unknown', 'subscriptionUnknown'],
        ['unsubscribe-refused', 'subscriptionEndRefused'],
    ] as const)('says an answer of %s in its own words', (outcome, key) => {
        expect(words({ state: answered(outcome) })).toBe(labels(key));
        expect(labels(key)).not.toBe('');
    });

    it('says nothing of one the broker dropped, socket open or not', () => {
        expect(words({ state: answered('unsubscribed') })).toBe('');
    });
});
