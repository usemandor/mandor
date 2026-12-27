import { describe, expect, it } from 'vitest';

import { directionBody, directionOfBody, MESSAGE_DIRECTIONS } from '../../src/index.js';

describe('who sends a saved message', () => {
    it('is the client or the server', () => {
        expect(MESSAGE_DIRECTIONS).toEqual(['outgoing', 'incoming']);
    });

    it('is what the body says, and the client when it says nothing known', () => {
        expect(directionOfBody({ direction: 'incoming' })).toBe('incoming');
        expect(directionOfBody({ direction: 'outgoing' })).toBe('outgoing');
        expect(directionOfBody({})).toBe('outgoing');
        expect(directionOfBody({ direction: 'sideways' })).toBe('outgoing');
    });

    /** `undefined` and not an absent key: a write over a file takes a written direction away. */
    it('is written by a key only for the server', () => {
        expect(directionBody('incoming')).toEqual({ direction: 'incoming' });
        expect(directionBody('outgoing')).toStrictEqual({ direction: undefined });
        expect(directionBody(undefined)).toStrictEqual({ direction: undefined });
    });
});
