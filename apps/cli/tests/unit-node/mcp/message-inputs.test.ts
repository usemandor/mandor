import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { messageInputs } from '../../../src/mcp/message-inputs.js';

const INPUT = messageInputs({ channel: z.string().optional() });

describe('what the two tools of one kind of message take', () => {
    it('asks a create where the message goes and what it is called', () => {
        expect(INPUT.create.safeParse({ parent: 'a/b', name: 'Join', channel: 'x' }).data).toEqual({
            parent: 'a/b',
            name: 'Join',
            channel: 'x',
        });
        expect(INPUT.create.safeParse({ name: 'Join' }).success).toBe(false);
    });

    it('asks an update which message it read, and only what changes', () => {
        expect(INPUT.update.safeParse({ id: 'a/b', expectedHash: 'h' }).success).toBe(true);
        expect(INPUT.update.safeParse({ id: 'a/b' }).success).toBe(false);
    });
});
