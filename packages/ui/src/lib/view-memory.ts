/**
 * What a view remembers while it is off screen, filed by key and gone with whoever owns it. A
 * value somebody shows is claimed, and the claim let go forgets it, unless the owner is on its
 * way off screen to come back: then what unmounts is exactly what has to be found again.
 */
export type ViewMemory = {
    /** The owner is drawn again. */
    arrive: () => void;
    /**
     * Holds the value while somebody shows it. `away` says that what shows it, and not the whole
     * owner, unmounts only to come back: a part of the owner that closes.
     */
    claim: (key: string, away?: () => boolean) => () => void;
    /** The owner is gone for good: everything held is let go. */
    dispose: () => void;
    /** Whether the owner, off screen, is not the one in front, so coming back is a return. */
    readonly hidden: boolean;
    /** Keeps something that has to be let go of, such as a document, until `dispose`. */
    hold: (key: string, take: () => () => void) => void;
    /** The owner unmounts only to come back. */
    leave: (hidden: boolean) => void;
    readonly leaving: boolean;
    /** The value of `key`, which is `start` the first time it is asked for. */
    read: <T>(key: string, start: T) => T;
    /** Hears every write of one key. */
    subscribe: (key: string, heard: () => void) => () => void;
    write: (key: string, value: unknown) => void;
};

export function createViewMemory(): ViewMemory {
    const values = new Map<string, unknown>();
    const claims = new Map<string, number>();
    const holds = new Map<string, () => void>();
    const listeners = new Map<string, Set<() => void>>();
    const owner = { gone: false, hidden: false, leaving: false };

    // Later than the release: the double mount of strict mode claims again in the same turn.
    function forgetUnclaimed(key: string): void {
        if (claims.get(key) === 0) {
            claims.delete(key);
            values.delete(key);
        }
    }

    return {
        get hidden() {
            return owner.hidden;
        },
        get leaving() {
            return owner.leaving;
        },
        arrive: () => {
            owner.leaving = false;
        },
        leave: (hidden) => {
            owner.hidden = hidden;
            owner.leaving = true;
        },
        claim: (key, away) => {
            claims.set(key, (claims.get(key) ?? 0) + 1);

            return () => {
                claims.set(key, (claims.get(key) ?? 1) - 1);

                if (!owner.leaving && away?.() !== true) {
                    queueMicrotask(() => {
                        forgetUnclaimed(key);
                    });
                }
            };
        },
        dispose: () => {
            owner.gone = true;
            holds.forEach((release) => {
                release();
            });
            holds.clear();
        },
        hold: (key, take) => {
            if (!owner.gone && !holds.has(key)) {
                holds.set(key, take());
            }
        },
        read: <T>(key: string, start: T): T => {
            if (!values.has(key)) {
                values.set(key, start);
            }

            // A key is written by the one that reads it, with one type.
            return values.get(key) as T;
        },
        subscribe: (key, heard) => {
            const heeding = listeners.get(key) ?? new Set();

            listeners.set(key, heeding.add(heard));

            return () => {
                heeding.delete(heard);

                if (heeding.size === 0 && listeners.get(key) === heeding) {
                    listeners.delete(key);
                }
            };
        },
        write: (key, value) => {
            values.set(key, value);
            listeners.get(key)?.forEach((heard) => {
                heard();
            });
        },
    };
}
