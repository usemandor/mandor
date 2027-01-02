import { LIVE_EVENTS_KEPT } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { formatArrival } from '../../../src/renderer/response/lib/format-arrival.js';
import { eventsOfBody } from '../../../src/renderer/response/lib/heard-events.js';

function bytes(text: string): Uint8Array {
    return new TextEncoder().encode(text);
}

describe('the events a body reads back', () => {
    it('numbers each event and keeps its name', () => {
        const listed = eventsOfBody(bytes('event: ping\ndata: 1\n\ndata: 2\n\n'));

        expect(listed).toEqual({
            events: [
                { data: '1', event: 'ping', seq: 1 },
                { data: '2', seq: 2 },
            ],
            dropped: 0,
            oversized: 0,
        });
    });

    it('leaves out an event too big to list and says how many', () => {
        const listed = eventsOfBody(bytes(`data: ${'x'.repeat(2 * 1024 * 1024)}\n\ndata: ok\n\n`));

        expect(listed.oversized).toBe(1);
        expect(listed.events.map((event) => event.data)).toEqual(['ok']);
    });

    it('keeps only the latest of a long body', () => {
        const listed = eventsOfBody(bytes('data: 1\n\n'.repeat(LIVE_EVENTS_KEPT + 3)));

        expect(listed.events).toHaveLength(LIVE_EVENTS_KEPT);
        expect(listed.dropped).toBe(3);
        expect(listed.events[0]?.seq).toBe(4);
    });

    it('writes the hour an event arrived at on a 24 hour clock', () => {
        const at = new Date(2026, 0, 1, 13, 4, 5).getTime();

        expect(formatArrival(at, 'en')).toBe('13:04:05');
    });
});
