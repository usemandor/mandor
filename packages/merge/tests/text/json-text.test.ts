import { describe, expect, it } from 'vitest';

import { isCleanJson } from '../../src/text/json-text.js';

describe('a JSON text that says each key once', () => {
    it('is an object or a list', () => {
        expect(['{"a":1}', ' [1, {"a": 2}]\n'].map(isCleanJson)).toEqual([true, true]);
        expect(['1', '"a"', 'plain text', '{"a":}', '{"a":1'].map(isCleanJson)).toEqual([
            false,
            false,
            false,
            false,
            false,
        ]);
    });

    it('reads a variable written bare as a value, and one inside a text as written', () => {
        expect(isCleanJson('{"id": {{id}}, "n": [{{a}}{{b}}, "{{c}}"]}')).toBe(true);
        expect(isCleanJson('{"{{a}}": 1, "{{b}}": 2}')).toBe(true);
        expect(isCleanJson('{"{{a}}": 1, "{{a}}": 2}')).toBe(false);
        expect(isCleanJson('{"a": {{id}}, "a": 2}')).toBe(false);
    });

    it('reads past comments and a comma left after the last entry, as the editor does', () => {
        expect(isCleanJson('// head\n{"a": 1, /* "a": 2 */ "u": "http://x", }')).toBe(true);
        expect(isCleanJson('{"a": [1, 2, // last\n], }')).toBe(true);
        expect(isCleanJson('{"a": 1, // once\n"a": 2}')).toBe(false);
        expect(isCleanJson('{"a": "1,}"} /* never closed')).toBe(false);
    });

    it('is not one where an object names a key twice, however it is spelled', () => {
        expect(isCleanJson('{"a":1,"a":2}')).toBe(false);
        expect(isCleanJson('{"x":[{"a":1,"\\u0061":2}]}')).toBe(false);
    });

    it('lets two objects name the same key, and a value look like one', () => {
        expect(isCleanJson('[{"a":1},{"a":"a:,{}[]\\"a\\":"}]')).toBe(true);
        expect(isCleanJson('{"a":{"a":1},"b":["a","a"]}')).toBe(true);
    });
});
