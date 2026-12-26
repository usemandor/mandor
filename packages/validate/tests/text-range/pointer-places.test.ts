import { afterEach, describe, expect, it, vi } from 'vitest';

import { placesIn } from '../../src/text-range/pointer-places.js';

describe('placesIn', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    const text =
        '{\n  // owner\n  "data": {\n    "expire": 1735689600,\n    "tags": ["a", "b"]\n  },\n}';

    it('says the line a pointer lands on and the value it holds there, as compact JSON', () => {
        const at = placesIn(text);

        expect(at('/data/expire')).toEqual({ excerpt: '1735689600', line: 4 });
        expect(at('/data/tags')).toEqual({ excerpt: '["a","b"]', line: 5 });
        expect(at('')).toEqual({
            excerpt: '{"data":{"expire":1735689600,"tags":["a","b"]}}',
            line: 1,
        });
    });

    it('cuts a long value short, since it is only read on one line', () => {
        const long = JSON.stringify({ text: 'x'.repeat(500) });

        expect(placesIn(long)('/text')?.excerpt).toHaveLength(200);
    });

    it('cuts a long value without writing the whole of it out', () => {
        const value = { list: Array.from({ length: 1000 }, () => 'abcdefghij'), note: 'x' };
        const at = placesIn(JSON.stringify(value));
        const written = vi.spyOn(JSON, 'stringify');
        const excerpt = at('')?.excerpt;
        const longest = Math.max(...written.mock.results.map((each) => String(each.value).length));

        vi.restoreAllMocks();

        expect(excerpt).toBe(JSON.stringify(value).slice(0, 200));
        expect(longest).toBeLessThanOrEqual(202);
    });

    it('reads every kind of value as compact JSON', () => {
        const value = { a: [null, true, -1.5, 'q"\n', {}, []], b: { c: 'd' } };

        expect(placesIn(JSON.stringify(value, null, 4))('')?.excerpt).toBe(JSON.stringify(value));
    });

    it('counts the lines of a text with either ending, its first and last values included', () => {
        const at = placesIn('[1,\r\n2,\r\n\r\n3]');

        expect([at('/0')?.line, at('/1')?.line, at('/2')?.line]).toEqual([1, 2, 4]);
    });

    it('has no place for a pointer that leaves the text, nor in a text it cannot read', () => {
        expect(placesIn(text)('/data/missing')).toBeUndefined();
        expect(placesIn('{"a": ')('/a')).toBeUndefined();
        expect(placesIn('')('')).toBeUndefined();
    });
});
