import type { StreamEvent } from './event-stream-parser.js';

/** How many events are kept, and how much they may weigh as the strings of a window. */
export type EventBounds = { events: number; bytes: number };

/** A string of a window holds two bytes a character. */
function weightOf({ data, event = '', eventId = '' }: StreamEvent): number {
    return (data.length + event.length + eventId.length) * 2;
}

/**
 * The latest events of a stream, held under a ceiling: the oldest go first and are counted, so an
 * endless stream costs whoever lists it no more than this.
 */
export class LatestEvents<Held extends StreamEvent> {
    private held: Held[] = [];
    private bytes = 0;
    private gone = 0;

    constructor(private readonly bounds: EventBounds) {}

    get events(): readonly Held[] {
        return this.held;
    }

    /** How many went since the last drain. */
    get dropped(): number {
        return this.gone;
    }

    add(events: readonly Held[]): void {
        for (const event of events) {
            this.held.push(event);
            this.bytes += weightOf(event);
        }

        this.trim();
    }

    /** What is held and what went, handed over: the next drain starts from nothing. */
    drain(): { events: Held[]; dropped: number } {
        const drained = { events: this.held, dropped: this.gone };

        this.held = [];
        this.bytes = 0;
        this.gone = 0;

        return drained;
    }

    private trim(): void {
        let count = 0;

        for (const event of this.held) {
            if (this.held.length - count <= this.bounds.events && this.bytes <= this.bounds.bytes) {
                break;
            }

            this.bytes -= weightOf(event);
            count += 1;
        }

        this.held.splice(0, count);
        this.gone += count;
    }
}
