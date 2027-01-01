import { describe, expect, it } from 'vitest';

import { LatestEvents, type StreamEvent } from '../src/index.js';

function events(...data: string[]): StreamEvent[] {
    return data.map((text) => ({ data: text }));
}

describe('keeping the latest events', () => {
    it('keeps everything that fits', () => {
        const held = new LatestEvents({ events: 3, bytes: 1_000 });

        held.add(events('a', 'b'));

        expect(held.events).toEqual(events('a', 'b'));
        expect(held.dropped).toBe(0);
    });

    it('drops the oldest past the count and says how many', () => {
        const held = new LatestEvents({ events: 2, bytes: 1_000 });

        held.add(events('a', 'b', 'c'));
        held.add(events('d'));

        expect(held.events).toEqual(events('c', 'd'));
        expect(held.dropped).toBe(2);
    });

    /** Two bytes a character, its name and id with it. */
    it('drops the oldest past the weight', () => {
        const held = new LatestEvents({ events: 100, bytes: 20 });

        held.add([{ data: 'aaaa' }, { data: 'bb', event: 'x', eventId: '7' }]);
        held.add(events('cccc'));

        expect(held.events).toEqual([{ data: 'bb', event: 'x', eventId: '7' }, { data: 'cccc' }]);
        expect(held.dropped).toBe(1);
    });

    it('holds nothing of an event heavier than the ceiling', () => {
        const held = new LatestEvents({ events: 100, bytes: 4 });

        held.add(events('aaaaaaaa'));

        expect(held.events).toEqual([]);
        expect(held.dropped).toBe(1);
    });

    it('starts again from nothing once drained', () => {
        const held = new LatestEvents({ events: 1, bytes: 1_000 });

        held.add(events('a', 'b'));

        expect(held.drain()).toEqual({ events: events('b'), dropped: 1 });
        expect(held.drain()).toEqual({ events: [], dropped: 0 });
    });

    it('stays bounded over a stream that never ends', () => {
        const held = new LatestEvents({ events: 500, bytes: 1_000_000 });

        for (let sent = 0; sent < 200_000; sent += 1) {
            held.add([{ data: String(sent) }]);
        }

        expect(held.events).toHaveLength(500);
        expect(held.events[0]).toEqual({ data: '199500' });
        expect(held.dropped).toBe(199_500);
    });
});
