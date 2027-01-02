import type { ActivityRecord } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { SubscriptionNames } from '../../../../src/main/ws/subscription-names.js';

function frame(event: string | undefined, more: Partial<ActivityRecord> = {}): ActivityRecord {
    return { direction: 'in', data: '', at: 1, event, ...more };
}

function entry(destination: string) {
    return { destination, enabled: true };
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

        names.asked('broker', { written: '{{all}}', destination: '#' }, entry('{{all}}'));

        expect(names.dropped('broker', '{{all}}')).toBe('#');
        expect(names.dropped('broker', 'unknown/x')).toBe('unknown/x');
    });

    it('tells each line that writes a filter what the broker says of it', () => {
        const names = opened();

        names.asked(
            'broker',
            { written: 'home/kitchen', destination: 'home/kitchen' },
            entry('home/kitchen'),
        );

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

    it('hands a renewal the lines switched on, each as the connection writes it', () => {
        const names = new SubscriptionNames();
        const written = { destination: 'home/{{room}}', enabled: true, mqtt: { qos: 2 as const } };

        names.opened(
            'broker',
            [
                { written: 'home/{{room}}', destination: 'home/kitchen' },
                { written: 'gone', destination: 'gone' },
            ],
            [written, entry('gone'), { destination: 'off', enabled: false }],
        );
        names.dropped('broker', 'gone');

        expect(names.renewing('broker').entries).toEqual([written]);
        expect(names.renewing('unknown').entries).toEqual([]);
    });

    it('knows a renewed line by its new filter, and leaves out one switched meanwhile', () => {
        const names = opened();

        names.asked('broker', { written: 'late', destination: 'late' }, entry('late'));

        const lines = names.renewing('broker');

        names.dropped('broker', 'late');

        expect(
            lines.settle([
                { written: 'home/{{room}}', destination: 'home/hall' },
                { written: 'late', destination: 'late' },
                { written: 'unknown', destination: 'unknown' },
            ]),
        ).toEqual([{ written: 'home/{{room}}', destination: 'home/hall' }]);
        expect(lines.settle()).toEqual([]);
        expect(
            names.statesOf('broker', [frame('home/hall', { subscription: 'subscribed' })]),
        ).toMatchObject({ subscriptions: [{ destination: 'home/{{room}}' }] });
    });

    it('says nothing of a batch with no subscription, and forgets on clear', () => {
        const names = opened();

        expect(names.statesOf('broker', [frame('home/kitchen')])).toEqual({});

        names.clear();

        expect(names.dropped('broker', 'home/{{room}}')).toBe('home/{{room}}');
    });
});
