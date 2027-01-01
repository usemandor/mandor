import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { writtenInputs } from '../../../src/mcp/written-inputs.js';

const inputs = writtenInputs({ url: z.string().optional() });

describe('what the create and the update of a kind of request take (written-inputs)', () => {
    it('takes the parent to create and the read to update, beside the fields of the kind', () => {
        const created = { parent: 'folder', name: 'Get', url: 'a' };
        const updated = { id: 'one', expectedHash: 'hash', url: 'b' };

        expect(inputs.create.safeParse(created).data).toEqual(created);
        expect(inputs.update.safeParse(updated).data).toEqual(updated);
    });

    it('refuses a field of the other, and one it does not know', () => {
        expect(inputs.create.safeParse({ parent: 'f', name: 'n', id: 'one' }).success).toBe(false);
        expect(inputs.update.safeParse({ id: 'one', expectedHash: 'h', uri: '' }).success).toBe(
            false,
        );
    });
});
