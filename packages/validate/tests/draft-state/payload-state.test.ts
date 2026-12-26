import { describe, expect, it } from 'vitest';

import { payloadState } from '../../src/draft-state/payload-state.js';

describe('what a payload offers to a generation (payloadState)', () => {
    it('is blank while nothing is written', () => {
        expect(payloadState('\n  ')).toBe('blank');
    });

    it('is broken while the text is not JSON that reads', () => {
        expect(payloadState('{ "id": ')).toBe('broken');
    });

    it('is ready once it reads', () => {
        expect(payloadState('{ "id": 1 }')).toBe('ready');
        expect(payloadState('[]')).toBe('ready');
    });

    it('is ready with what the editor and the send allow: comments, commas and templates', () => {
        expect(payloadState('{ "id": {{id}}, // the order\n }')).toBe('ready');
    });
});
