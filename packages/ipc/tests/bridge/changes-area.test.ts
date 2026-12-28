import { describe, expect, it } from 'vitest';

import type { ChangesArea } from '../../src/bridge/changes-area.js';

describe('the history area of the bridge', () => {
    it('reads and adds to the history, with no verb that rewrites it', () => {
        const verbs = {
            diff: 1,
            list: 1,
            onMoved: 1,
            pending: 1,
            read: 1,
            restore: 1,
            undo: 1,
        } satisfies Record<keyof ChangesArea, number>;

        expect(Object.keys(verbs)).toHaveLength(7);
    });
});
