import { ACTIVITY_WINDOW_BYTES } from '@mandor/ipc';

import type { ActivityEntry } from './activity-entry.js';
import { activityKept } from './activity-kept.js';

/** What a buffer holds once trimmed, and how many entries the trimming let go of. */
type Trimmed = { dropped: number; kept: ActivityEntry[] };

function weightOf(buffer: readonly ActivityEntry[]): number {
    return buffer.reduce((total, each) => total + each.bytes, 0);
}

/**
 * Drops from the front until both caps hold: how many entries the person keeps, and what they
 * weigh. The newest entry is never dropped: one frame larger than the whole cap is still the
 * frame that just arrived, and hiding it would be losing the very thing the panel is for. It says
 * how many it dropped, for the list to say.
 */
export function trimmedBuffer(buffer: readonly ActivityEntry[]): Trimmed {
    const limit = activityKept.getState().entries;
    let held = weightOf(buffer);
    let start = 0;

    while (
        start < buffer.length - 1 &&
        (buffer.length - start > limit || held > ACTIVITY_WINDOW_BYTES)
    ) {
        held -= buffer[start]?.bytes ?? 0;
        start += 1;
    }

    return { dropped: start, kept: buffer.slice(start) };
}
