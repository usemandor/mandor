import { describe, expect, it } from 'vitest';

import type { FrameView } from '../../../../src/mcp/connection-test/frame-view.js';
import { newUnsentFrames } from '../../../../src/mcp/connection-test/unsent-frames.js';

const RECORD = { at: 1, data: 'a', direction: 'out' } as const;

function frame(): FrameView {
    return { data: 'a', direction: 'out', ms: 0 };
}

describe('the sends of a socket under test', () => {
    it('marks only the frame of the one that never left', () => {
        const unsent = newUnsentFrames();
        const [first, second] = [frame(), frame()];

        unsent.follow({ ...RECORD, sendId: 1 }, first);
        unsent.follow({ ...RECORD, sendId: 2 }, second);
        expect(unsent.any()).toBe(false);

        unsent.takeBack({ ...RECORD, sendId: 2, unsent: true });

        expect(unsent.any()).toBe(true);
        expect(first.unsent).toBeUndefined();
        expect(second.unsent).toBe(true);
    });

    /** Past the room of the report no frame is kept, and the test still has to fail. */
    it('counts one whose frame was not kept', () => {
        const unsent = newUnsentFrames();

        unsent.takeBack({ ...RECORD, sendId: 9, unsent: true });

        expect(unsent.any()).toBe(true);
    });
});
