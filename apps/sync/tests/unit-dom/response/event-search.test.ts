import { describe, expect, it } from 'vitest';

import { eventMatcherOf } from '../../../src/renderer/response/lib/event-search.js';
import { eventBytes, eventBytesOf } from '../../../src/renderer/response/lib/event-weight.js';
import type { HeardEvent } from '../../../src/renderer/response/lib/heard-events.js';

const EVENT: HeardEvent = { data: '{"city":"Cañete"}', event: 'Alert', eventId: 'ab-7', seq: 1 };

describe('which events a search leaves (eventMatcherOf)', () => {
    it.each(['cañETE', 'alert', 'AB-7', '  city ', ''])('leaves the one that says %j', (query) => {
        expect(eventMatcherOf(query)(EVENT)).toBe(true);
    });

    it('leaves out the one that does not, and answers the same when asked again', () => {
        const matches = eventMatcherOf('lima');

        expect(matches(EVENT)).toBe(false);
        expect(matches(EVENT)).toBe(false);
        expect(matches({ data: 'Lima', seq: 2 })).toBe(true);
    });
});

describe('what an event weighs', () => {
    it('counts the bytes it came in and not its letters', () => {
        expect(eventBytesOf({ data: 'ñ→', seq: 1 })).toBe(5);
        expect(new TextDecoder().decode(eventBytes(EVENT))).toBe(EVENT.data);
    });
});
