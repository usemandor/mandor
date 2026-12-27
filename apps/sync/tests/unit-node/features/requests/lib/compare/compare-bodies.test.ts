import { describe, expect, it } from 'vitest';

import { compareBodies } from '../../../../../../src/renderer/features/requests/lib/compare/compare-bodies.js';

describe('the bodies of a comparison (compare-bodies)', () => {
    it('walks two JSON bodies', () => {
        const result = compareBodies('{"a":1}', '{"a": 2}');

        expect(result.json).toBe(true);
        expect(result.differences).toBe(0);
        expect(result.changes).toBe(1);
        expect(compareBodies('{"a":1}', '{"a":"2"}').differences).toBe(1);
    });

    it('takes two equal texts as nothing to see', () => {
        expect(compareBodies('one\ntwo', 'one\ntwo')).toEqual({
            changes: 0,
            differences: 0,
            json: false,
        });
    });

    it('takes two different texts as one other content, counted as a change', () => {
        expect(compareBodies('one\ntwo', 'one\nthree')).toEqual({
            changes: 1,
            differences: 0,
            json: false,
        });
    });

    it('takes a JSON body against a text as a text', () => {
        const result = compareBodies('{"a":1}', 'oops');

        expect(result.json).toBe(false);
        expect(result.changes).toBe(1);
    });

    it('takes an empty expected body against an empty received one as equal', () => {
        expect(compareBodies('', '').differences).toBe(0);
        expect(compareBodies('', '').changes).toBe(0);
    });

    it('tells apart two numbers too big for a JavaScript number', () => {
        const result = compareBodies('{"id":9007199254740993}', '{"id":9007199254740992}');

        expect(result).toEqual({ changes: 1, differences: 0, json: true });
    });

    it('takes a number written two ways as the same value', () => {
        const result = compareBodies('[1.10,100,0,12.50]', '[1.1,1e2,-0,1250e-2]');

        expect(result).toEqual({ changes: 0, differences: 0, json: true });
    });
});

describe('two bodies nested past what any payload nests', () => {
    /** Walking them, or laying them out side by side, would overflow the stack. */
    it('are taken as plain text', () => {
        const deep = `${'['.repeat(20_000)}${']'.repeat(20_000)}`;

        expect(compareBodies(deep, deep)).toEqual({ changes: 0, differences: 0, json: false });
        expect(compareBodies(deep, '{}')).toEqual({ changes: 1, differences: 0, json: false });
    });
});
