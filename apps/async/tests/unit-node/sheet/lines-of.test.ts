import { describe, expect, it } from 'vitest';

import { linesOf } from '../../../src/renderer/sheet/lib/lines-of.js';

describe('the lines a body asks room for', () => {
    it('counts every line of the text, the last one ended or not', () => {
        expect(linesOf('{\n    "a": 1\n}')).toBe(3);
        expect(linesOf('one\n')).toBe(2);
        expect(linesOf('one')).toBe(1);
    });

    it('asks for none while there is nothing written', () => {
        expect(linesOf('')).toBe(0);
    });
});
