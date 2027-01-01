import { pickByKind, type ActivityEntry, type ByEntryKind } from '../activity-entry.js';
import { activityText } from '../activity-text.js';
import { addressCovers } from './address-covers.js';
import { frameOf } from './frame-of.js';

/**
 * Which sides of the timeline stay drawn. `other` is the side of what went wrong without
 * crossing the wire — a fault — so hiding the two directions never takes the errors off the
 * panel with them.
 */
export type TimelineSides = {
    inbound: boolean;
    other: boolean;
    outbound: boolean;
};

/**
 * The state of the head of the timeline: the sides still drawn, what the search asks for,
 * whether the timeline keeps only what breaks its schema, whether the heartbeat of the protocol
 * is drawn, and the one operation it is held to, if any.
 */
export type TimelineNarrowing = {
    /** Whether the pings, pongs and keepalives of a GraphQL connection are drawn. */
    keepalive: boolean;
    /** The operation the timeline is held to; none draws every one. */
    operationId: string | null;
    query: string;
    schemaOnly: boolean;
    /** The subscription the timeline is held to, as its filter: only what came in through it. */
    topicFilter?: string | undefined;
    /** Whether that filter is one address, as STOMP has them, and not a pattern. */
    topicWhole?: boolean | undefined;
    sides: TimelineSides;
};

/** One stable narrowing for every resource the head never touched: no copy, no redraw. */
export const RESTING_NARROWING: Readonly<TimelineNarrowing> = Object.freeze({
    keepalive: false,
    operationId: null,
    query: '',
    schemaOnly: false,
    sides: Object.freeze({ inbound: true, other: true, outbound: true }),
});

/** The head with nothing held back, the keepalive too: what «Show all» puts the timeline back to. */
export const SHOW_ALL_NARROWING: Readonly<TimelineNarrowing> = Object.freeze({
    ...RESTING_NARROWING,
    keepalive: true,
});

const SIDE_OF_DIRECTION = { in: 'inbound', out: 'outbound' } as const;

/**
 * The side of the timeline an entry counts on. The socket coming up or going down counts on
 * none: it frames everything else, so no side hides it.
 */
const SIDE_OF_KIND: ByEntryKind<keyof TimelineSides | undefined> = {
    'connection-message': (entry) => SIDE_OF_DIRECTION[entry.detail.direction],
    'connection-fault': () => 'other',
    'connection-status': () => undefined,
    'connection-script': () => 'other',
};

function drawnSide(entry: ActivityEntry, sides: TimelineSides): boolean {
    const side = pickByKind(SIDE_OF_KIND, entry);

    return side === undefined || sides[side];
}

/** The frames a GraphQL connection sends only to show it is there. */
const HEARTBEAT: ReadonlySet<string | undefined> = new Set(['keepalive', 'ping', 'pong']);

/** Whether the entry is one of those frames, which the timeline hides until it is asked. */
export function isHeartbeat(entry: ActivityEntry): boolean {
    return HEARTBEAT.has(frameOf(entry)?.graphql?.message);
}

function drawnHeartbeat(entry: ActivityEntry, keepalive: boolean): boolean {
    return keepalive || !isHeartbeat(entry);
}

/**
 * What stands out of an operation is drawn whichever one is looked at: the socket coming up, a
 * fault, a script note. They frame every operation, and none belongs to one.
 */
function drawnOperation(entry: ActivityEntry, operationId: string | null): boolean {
    const frame = frameOf(entry);

    return (
        operationId === null || frame === undefined || frame.graphql?.operationId === operationId
    );
}

/**
 * Held to a subscription, a message stays only when it arrived through it; what is no message
 * frames every one of them and stays.
 */
function drawnTopic(
    entry: ActivityEntry,
    { topicFilter: filter, topicWhole }: TimelineNarrowing,
): boolean {
    const frame = frameOf(entry);

    if (filter === undefined || frame === undefined) {
        return true;
    }

    return (
        frame.direction === 'in' &&
        frame.subscription === undefined &&
        addressCovers(filter, frame.event, topicWhole)
    );
}

function drawn(entry: ActivityEntry, narrowing: TimelineNarrowing, query: string): boolean {
    return (
        drawnSide(entry, narrowing.sides) &&
        drawnHeartbeat(entry, narrowing.keepalive) &&
        drawnOperation(entry, narrowing.operationId) &&
        drawnTopic(entry, narrowing) &&
        matches(entry, query)
    );
}

/**
 * The narrowing that still stands: an operation is held only while the list has a frame of it or
 * it still runs. Past that the menu no longer offers it, and holding it would hide every new frame.
 */
export function standingNarrowing(
    narrowing: TimelineNarrowing,
    entries: readonly ActivityEntry[],
    alive: readonly { operationId: string }[],
): TimelineNarrowing {
    const { operationId } = narrowing;
    const standing =
        operationId === null ||
        alive.some((each) => each.operationId === operationId) ||
        entries.some((entry) => frameOf(entry)?.graphql?.operationId === operationId);

    return standing ? narrowing : { ...narrowing, operationId: null };
}

function matches(entry: ActivityEntry, query: string): boolean {
    return query === '' || activityText(entry).toLowerCase().includes(query);
}

/**
 * The timeline as the head of the panel leaves it: the sides still checked, without the heartbeat
 * of the protocol unless it is asked for, held to one operation when one is chosen, narrowed by
 * what the search field holds, and — while the schema mark is on — held to the entries the judge
 * condemned. What carries no verdict yet stays out: the mark vouches for what it named and for
 * nothing else. The tally of the foot runs on the full timeline either way — the foot says what
 * the connection moved, not what the filter leaves on screen.
 */
export function narrowTimeline(
    entries: readonly ActivityEntry[],
    narrowing: TimelineNarrowing,
    offenders?: ReadonlySet<string>,
): ActivityEntry[] {
    const query = narrowing.query.trim().toLowerCase();

    return entries.filter((entry) => {
        if (!drawn(entry, narrowing, query)) {
            return false;
        }

        return !narrowing.schemaOnly || (offenders?.has(entry.id) ?? false);
    });
}
