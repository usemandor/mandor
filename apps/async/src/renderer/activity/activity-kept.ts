import { ACTIVITY_WINDOW_BYTES } from '@mandor/ipc';
import { createStore } from 'zustand/vanilla';

/** Entries each connection keeps until the settings say: the count they start at. */
export const ACTIVITY_KEPT_AT_FIRST = 500;

type ActivityKept = {
    /** How many entries each resource keeps; past it the oldest leave the list. */
    entries: number;
    /** What the entries of each resource may weigh together; past it the oldest leave too. */
    bytes: number;
};

/**
 * How much activity the person chose to keep per connection, in entries and in bytes. They are
 * settings of the window, not of what one origin holds, so leaving an origin keeps them.
 */
// store-scope: window — a setting of the window outlives every origin the window opens
export const activityKept = createStore<ActivityKept>()(() => ({
    entries: ACTIVITY_KEPT_AT_FIRST,
    bytes: ACTIVITY_WINDOW_BYTES,
}));
