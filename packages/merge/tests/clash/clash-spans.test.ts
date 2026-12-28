import { describe, expect, it } from 'vitest';

import { joinedSpans, spanOf, type Span } from '../../src/clash/clash-spans.js';

const OURS = ['a', 'b', 'c', 'd'].map((text) => ({ text }));

function span(unit: string, start: number, end: number): Span {
    return { units: [unit], start, end, theirs: [] };
}

describe('where the questions show in the lines of ours', () => {
    it('takes one stretch from the first change to the last', () => {
        const other = ['a', 'x', 'c', 'y'].map((text) => ({ text }));

        expect(spanOf(['u'], OURS, other)).toEqual({
            units: ['u'],
            start: 1,
            end: 4,
            theirs: other.slice(1),
        });
        expect(spanOf(['u'], OURS, OURS)).toBeUndefined();
    });

    it('grows over the lines that hang from the last one that changed', () => {
        const lines = (texts: string[]) => texts.map((text) => ({ text }));
        const other = lines(['x:', '  one', 'b']);
        const hanging = (line: { text: string } | undefined): boolean =>
            line?.text.startsWith(' ') === true;

        expect(spanOf(['u'], lines(['a:', '  one', 'b']), other, hanging)).toEqual({
            units: ['u'],
            start: 0,
            end: 2,
            theirs: other.slice(0, 2),
        });
    });

    it('joins those that share a line and leaves those that only touch', () => {
        const spans = [span('c', 3, 4), span('a', 0, 2), span('b', 1, 3)];
        const joined = joinedSpans(spans, (units) => ({ units, start: 0, end: 3, theirs: [] }));

        expect(joined.map((each) => each.units)).toEqual([['a', 'b'], ['c']]);
    });

    it('joins two insertions at one place, keeping the first span when rereading gives none', () => {
        const joined = joinedSpans([span('a', 2, 2), span('b', 2, 2)], () => undefined);

        expect(joined).toEqual([{ units: ['a', 'b'], start: 2, end: 2, theirs: [] }]);
    });
});
