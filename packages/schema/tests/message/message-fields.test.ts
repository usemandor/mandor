import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { MESSAGE_FIELDS_SHAPE } from '../../src/message/message-fields.js';

describe('the fields every message carries', () => {
    it('reads a message with only a name as an empty json one', () => {
        expect(z.object(MESSAGE_FIELDS_SHAPE).parse({ name: 'Hello' })).toEqual({
            name: 'Hello',
            payload: '',
            payloadType: 'json',
            schema: '',
        });
    });
});
