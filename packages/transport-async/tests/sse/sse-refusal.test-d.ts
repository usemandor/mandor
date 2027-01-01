import { describe, expectTypeOf, it } from 'vitest';

import type { SseRefusal } from '../../src/sse/sse-refusal.js';
import type { SseRefusedError } from '../../src/sse/sse-refused-error.js';

describe('the kinds of answer that turn a stream down', () => {
    it('are these six, and what a refusal carries', () => {
        expectTypeOf<SseRefusal>().toEqualTypeOf<
            'no-content' | 'not-stream' | 'redirected' | 'rejected' | 'unauthorized' | 'unreadable'
        >();
        expectTypeOf<SseRefusedError['reason']>().toEqualTypeOf<SseRefusal>();
    });
});
