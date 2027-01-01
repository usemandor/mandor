import type { ActivityRecord } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { SubscriptionNames } from '../../../../src/main/ws/subscription-names.js';

function frame(event: string | undefined, more: Partial<ActivityRecord> = {}): ActivityRecord {
    return { direction: 'in', data: '', at: 1, event, ...more };
}

function opened(): SubscriptionNames {
    const names = new SubscriptionNames();

    names.opened('broker', [{ written: 'home/{{room}}', destination: 'home/kitchen' }]);

    return names;
}

describe('how a connection writes the filters its broker knows', () => {
    it('tells what the broker says of a filter by the words of the connection', () => {
        const records = [
            frame('home/kitchen', { subscription: 'subscribed', qos: 1 }),
            frame('home/kitchen', { subscription: 'refused', reason: 'no', reasonCode: 135 }),
            frame('home/kitchen'),
            frame(undefined, { subscription: 'subscribed' }),
        ];

        expect(opened().statesOf('broker', records)).toEqual({
            subscriptions: [
                {
                    destination: 'home/{{room}}',
                    filter: 'home/kitchen',
                    outcome: 'subscribed',
                    qos: 1,
                },
                {
                    destination: 'home/{{room}}',
                    filter: 'home/kitchen',
                    outcome: 'refused',
                    reason: 'no',
                    reasonCode: 135,
                },
            ],
        });
    });

    it('says the id the broker names the subscription by', () => {
        const told = opened().statesOf('broker', [
            frame('home/kitchen', { subscription: 'subscribed', subscriptionId: 4 }),
        ]);

        expect(told.subscriptions?.[0]).toMatchObject({ id: 4 });
    });

    it('learns a filter asked for later, and finds it back by its words', () => {
        const names = opened();

        names.asked('broker', { written: '{{all}}', destination: '#' });

        expect(names.dropped('broker', '{{all}}')).toBe('#');
        expect(names.dropped('broker', 'unknown/x')).toBe('unknown/x');
    });

    it('tells each line that writes a filter what the broker says of it', () => {
        const names = opened();

        names.asked('broker', { written: 'home/kitchen', destination: 'home/kitchen' });

        const told = names.statesOf('broker', [
            frame('home/kitchen', { subscription: 'subscribed', qos: 1 }),
        ]);

        expect(told.subscriptions?.map((state) => state.destination)).toEqual([
            'home/{{room}}',
            'home/kitchen',
        ]);
    });

    it('still names a filter by its line after that line was switched off', () => {
        const names = opened();

        expect(names.dropped('broker', 'home/{{room}}')).toBe('home/kitchen');

        const told = names.statesOf('broker', [
            frame('home/kitchen', { subscription: 'unsubscribe-refused' }),
        ]);

        expect(told.subscriptions?.[0]?.destination).toBe('home/{{room}}');
    });

    it('says nothing of a batch with no subscription, and forgets on clear', () => {
        const names = opened();

        expect(names.statesOf('broker', [frame('home/kitchen')])).toEqual({});

        names.clear();

        expect(names.dropped('broker', 'home/{{room}}')).toBe('home/{{room}}');
    });
});
