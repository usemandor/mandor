import type { HeardEvent } from './heard-events.js';

/** What an event is found by: its name, its id and everything it carries. */
function searchTextOf({ data, event = '', eventId = '' }: HeardEvent): string {
    return `${event} ${eventId} ${data}`.toLowerCase();
}

/**
 * Which events say what is searched for. The answer for each is kept while the search stands: the
 * list asks again with every batch that arrives, and only the new ones are read then.
 */
export function eventMatcherOf(query: string): (event: HeardEvent) => boolean {
    const wanted = query.trim().toLowerCase();
    const known = new WeakMap<HeardEvent, boolean>();

    if (wanted === '') {
        return () => true;
    }

    return (event) => {
        const answer = known.get(event) ?? searchTextOf(event).includes(wanted);

        known.set(event, answer);

        return answer;
    };
}
