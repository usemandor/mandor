import { describe, expect, it } from 'vitest';

import { healSeams } from '../../src/text/json-commas.js';

function healed(lines: string[], ...seams: number[]): string[] {
    healSeams(lines, seams);

    return lines;
}

describe('the commas where two stretches of JSON meet', () => {
    it('adds the one two entries ask for, past blank lines', () => {
        expect(healed(['{', '  "a": 1', '', '  "b": 2', '}'], 3)).toEqual([
            '{',
            '  "a": 1,',
            '',
            '  "b": 2',
            '}',
        ]);
        expect(healed(['  }', '  {'], 1)).toEqual(['  },', '  {']);
        expect(healed(['  true', '  null', '  -1'], 1, 2)).toEqual(['  true,', '  null,', '  -1']);
    });

    it('takes the one left before a close', () => {
        expect(healed(['{', '  "a": 1,', '}'], 2)).toEqual(['{', '  "a": 1', '}']);
    });

    it('reads past comments, and sets the comma before them', () => {
        expect(healed(['  "a": 1 // uno', '  // dos', '  "b": {{b}}'], 2)).toEqual([
            '  "a": 1, // uno',
            '  // dos',
            '  "b": {{b}}',
        ]);
        expect(healed(['  "a": 1, /* uno */', '}'], 1)).toEqual(['  "a": 1 /* uno */', '}']);
    });

    it('sets the comma in its place after a comment that holds an emoji', () => {
        expect(healed(['  /* 😀 */ "a": 1', '  "b": 2'], 1)).toEqual([
            '  /* 😀 */ "a": 1,',
            '  "b": 2',
        ]);
    });

    it('leaves alone what needs none, and the ends of the text', () => {
        const lines = ['{', '  "a":', '  [', '  ]', '}'];

        expect(healed([...lines], 0, 1, 2, 3, 4, 5)).toEqual(lines);
    });
});
