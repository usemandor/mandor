import type { SettingsEditing } from '@mandor/ui';
import { useRef } from 'react';

import type { ResolvedRetry } from './lib/connection-settings.js';

/** The two waits of a retry, which may never cross: the first one and the longest one. */
type Wait = 'initialWaitMs' | 'maximumWaitMs';

/** Which wait the other one pushes, and when it does. */
const PAIRS: Record<Wait, { other: Wait; crosses: (typed: number, other: number) => boolean }> = {
    initialWaitMs: { other: 'maximumWaitMs', crosses: (typed, longest) => typed > longest },
    maximumWaitMs: { other: 'initialWaitMs', crosses: (typed, first) => typed < first },
};

/** What the other wait held before the field being written could push it. */
type Held = {
    typing: Wait;
    shown: number;
    /** What to write back: nothing where the other wait followed the defaults. */
    own: number | undefined;
    pushed: boolean;
};

/**
 * Writes the waits of a retry so they never cross: the one being written wins and takes the
 * other along. A number is written key by key, and its first keys are smaller than itself, so
 * the other wait is measured against what it held when the writing began, and goes back to it.
 */
export function useRetryWaits({ change, inheritanceOf, values }: SettingsEditing<ResolvedRetry>) {
    const held = useRef<Held | null>(null);

    function beforeWriting(typing: Wait): Held {
        const { other } = PAIRS[typing];
        const inheritance = inheritanceOf(other);
        const inherited = inheritance !== undefined && inheritance.reset === undefined;

        return {
            typing,
            shown: values[other],
            own: inherited ? undefined : values[other],
            pushed: false,
        };
    }

    return {
        write: (typing: Wait, wait: number): void => {
            const before = held.current?.typing === typing ? held.current : beforeWriting(typing);
            const { other, crosses } = PAIRS[typing];
            const crossed = crosses(wait, before.shown);
            const pair = crossed || before.pushed ? { [other]: crossed ? wait : before.own } : {};

            held.current = { ...before, pushed: before.pushed || crossed };
            change({ [typing]: wait, ...pair });
        },
        settle: (): void => {
            held.current = null;
        },
    };
}
