import type { ResourceUri } from '@mandor/schema';

import type { ActivityEntry } from './activity-entry.js';
import { trimmedBuffer } from './trimmed-buffer.js';

/** What waits for the next change of one timeline, under the same caps as the list. */
export type Waiting = {
    /** The caps let go of some of what waited, so all that stood before it goes too. */
    cut: boolean;
    dropped: number;
    entries: ActivityEntry[];
};

export type ActivityPace = {
    /** Takes entries in; `dropped` are the ones main left behind before them. */
    take: (resource: ResourceUri, entries: readonly ActivityEntry[], dropped: number) => void;
    /** Hands over what waits, now. */
    flush: () => void;
    forget: (resource: ResourceUri) => void;
    clear: () => void;
};

type Apply = (waiting: ReadonlyMap<ResourceUri, Waiting>) => void;

/**
 * Hands `apply` what arrives at most once per `interval`, for every timeline at once: many
 * talking connections redraw the window no more often than one. The first to arrive after a
 * pause goes at once. While the window is not seen nothing goes, and what waited goes as it is
 * seen again. An interval of zero paces nothing.
 */
export function createActivityPace(interval: number, apply: Apply): ActivityPace {
    let held = new Map<ResourceUri, Waiting>();
    let timer: ReturnType<typeof setTimeout> | undefined;

    function deliver(): void {
        const waiting = held;

        held = new Map();

        if (waiting.size > 0) {
            apply(waiting);
        }
    }

    /** Hands over what waits and opens an interval in which nothing else goes. */
    function pass(): void {
        if (held.size === 0) {
            return;
        }

        if (document.hidden) {
            document.addEventListener('visibilitychange', seen);

            return;
        }

        deliver();

        if (interval > 0) {
            timer = setTimeout(close, interval);
        }
    }

    function close(): void {
        timer = undefined;
        pass();
    }

    function seen(): void {
        if (!document.hidden) {
            stop();
            pass();
        }
    }

    function stop(): void {
        clearTimeout(timer);
        timer = undefined;
        document.removeEventListener('visibilitychange', seen);
    }

    return {
        take: (resource, entries, dropped) => {
            keep(held, resource, { entries, dropped });

            if (timer === undefined || document.hidden) {
                pass();
            }
        },
        flush: deliver,
        forget: (resource) => {
            held.delete(resource);
        },
        clear: () => {
            held = new Map();
            stop();
        },
    };
}

function keep(
    held: Map<ResourceUri, Waiting>,
    resource: ResourceUri,
    { entries, dropped }: { entries: readonly ActivityEntry[]; dropped: number },
): void {
    const before = held.get(resource) ?? { cut: false, dropped: 0, entries: [] };
    const trimmed = trimmedBuffer([...before.entries, ...entries]);

    held.set(resource, {
        cut: before.cut || trimmed.dropped > 0,
        dropped: before.dropped + dropped + trimmed.dropped,
        entries: trimmed.kept,
    });
}
