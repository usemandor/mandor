import { describe, expect, it } from 'vitest';

import { lentLines } from '../../src/editor/lent-block.js';

describe('the lines of a lent text', () => {
    it('are the ones between its outer braces, one step back', () => {
        expect(lentLines('{\n  "type": "object",\n  "a": {\n    "b": 1\n  }\n}', 2)).toEqual([
            '"type": "object",',
            '"a": {',
            '  "b": 1',
            '}',
        ]);
    });

    it('lays out a text written on one line', () => {
        expect(lentLines('{"type":"number","minimum":0}', 2)).toEqual([
            '"type": "number",',
            '"minimum": 0',
        ]);
    });

    it('gives a text that is no object as it is', () => {
        expect(lentLines('true', 2)).toEqual(['true']);
    });
});
