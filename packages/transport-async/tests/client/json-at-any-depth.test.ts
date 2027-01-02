import { describe, expect, it } from 'vitest';

import { jsonAtAnyDepth } from '../../src/client/json-at-any-depth.js';
import { markWrittenNumbers } from '../../src/client/written-numbers.js';
import { DEEP_JSON } from '../support/deep-json.js';

describe('a value written as JSON text', () => {
    it('reads as JSON.stringify writes it', () => {
        const value = {
            list: [1, -0.5, undefined, null, true, 'é\n"', [], {}],
            absent: undefined,
            'key "quoted"': { nested: [{ a: 1 }] },
        };

        expect(jsonAtAnyDepth(value)).toBe(JSON.stringify(value));
        expect(jsonAtAnyDepth('alone')).toBe('"alone"');
    });

    it('tells bytes by their size', () => {
        expect(jsonAtAnyDepth({ file: new Uint8Array(5) })).toBe('{"file":"[binary · 5 bytes]"}');
    });

    it('gives a number a double would rewrite back as it was written', () => {
        const marked = JSON.parse(markWrittenNumbers('[12345678901234567890,1.0]')) as unknown;

        expect(jsonAtAnyDepth(marked)).toBe('[12345678901234567890,1.0]');
    });

    it('writes a value however deep it nests', () => {
        expect(jsonAtAnyDepth(JSON.parse(DEEP_JSON))).toBe(DEEP_JSON);
    });
});
