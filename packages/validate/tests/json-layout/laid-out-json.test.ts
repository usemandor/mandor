import { describe, expect, it } from 'vitest';

import { laidOutJson } from '../../src/index.js';

describe('laying out a JSON text', () => {
    it('steps in by the spaces it is told, one line per member', () => {
        expect(laidOutJson('{"a":1,"b":[true]}', { size: 2, withTabs: false })).toBe(
            '{\n  "a": 1,\n  "b": [\n    true\n  ]\n}',
        );
    });

    it('steps in with a tab when told to', () => {
        expect(laidOutJson('{"a":1}', { size: 4, withTabs: true })).toBe('{\n\t"a": 1\n}');
    });

    /** A parse and a stringify would round the number and lose the rest. */
    it('keeps every token as it was written', () => {
        expect(
            laidOutJson('{"id":12345678901234567890, // big\n"n":{{count}}}', {
                size: 2,
                withTabs: false,
            }),
        ).toBe('{\n  "id": 12345678901234567890, // big\n  "n": {{count}}\n}');
    });
});
