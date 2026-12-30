import { httpResponseSchema } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import {
    sentNothing,
    sentResponseOf,
} from '../../../../src/renderer/features/history/lib/sent-response.js';

describe('what was sent, as the body view reads it', () => {
    it('keeps the headers and the body in a shape the view accepts', () => {
        const body = { encoding: 'utf8', kind: 'inline', text: 'hola' } as const;
        const read = sentResponseOf([['content-type', 'text/plain']], body);

        expect(httpResponseSchema.parse(read)).toMatchObject({
            body,
            headers: [['content-type', 'text/plain']],
        });
    });

    it('counts no body and an empty text as nothing sent', () => {
        expect(sentNothing(null)).toBe(true);
        expect(sentNothing({ encoding: 'utf8', kind: 'inline', text: '' })).toBe(true);
        expect(sentNothing({ encoding: 'utf8', kind: 'inline', text: 'a' })).toBe(false);
    });
});
