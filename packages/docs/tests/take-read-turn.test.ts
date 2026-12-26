import { describe, expect, it } from 'vitest';

import { takeReadTurn } from '../src/lib/take-read-turn.js';

describe('the turn of a text on screen', () => {
    it('is the last one taken for that text, whatever is taken for another', () => {
        const first = takeReadTurn('a');
        const second = takeReadTurn('a');

        takeReadTurn('b');

        expect(first()).toBe(false);
        expect(second()).toBe(true);
    });
});
