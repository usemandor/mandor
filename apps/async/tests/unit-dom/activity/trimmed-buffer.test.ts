import { afterEach, describe, expect, it } from 'vitest';

import type { ActivityEntry } from '../../../src/renderer/activity/activity-entry.js';
import { activityKept } from '../../../src/renderer/activity/activity-kept.js';
import { trimmedBuffer } from '../../../src/renderer/activity/trimmed-buffer.js';

function entry(index: number, bytes: number): ActivityEntry {
    return {
        at: index,
        bytes,
        detail: { at: index, code: 'unknown' },
        id: String(index),
        kind: 'connection-fault',
    };
}

afterEach(() => {
    activityKept.setState(activityKept.getInitialState());
});

describe('what a buffer keeps', () => {
    it('hands back the same buffer when both caps hold', () => {
        const buffer = [entry(0, 4), entry(1, 4)];

        activityKept.setState({ bytes: 8, entries: 2 });

        expect(trimmedBuffer(buffer)).toEqual({ dropped: 0, kept: buffer });
        expect(trimmedBuffer(buffer).kept).toBe(buffer);
    });

    it('drops the oldest past the count and past the weight, and says how many', () => {
        const buffer = [entry(0, 4), entry(1, 4), entry(2, 4)];

        activityKept.setState({ bytes: 100, entries: 2 });
        expect(trimmedBuffer(buffer)).toEqual({ dropped: 1, kept: buffer.slice(1) });

        activityKept.setState({ bytes: 5, entries: 10 });
        expect(trimmedBuffer(buffer)).toEqual({ dropped: 2, kept: buffer.slice(2) });
    });

    it('keeps the newest entry even when it alone weighs more than the cap', () => {
        const newest = entry(1, 50);

        activityKept.setState({ bytes: 10, entries: 10 });

        expect(trimmedBuffer([entry(0, 1), newest])).toEqual({ dropped: 1, kept: [newest] });
    });
});
