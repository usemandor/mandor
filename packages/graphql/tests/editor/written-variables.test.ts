import { describe, expect, it } from 'vitest';

import { writtenVariables } from '../../src/editor/written-variables.js';

describe('how many variables the text of an operation writes', () => {
    it.each([
        ['an object with none', '{}', 0],
        ['one key', '{ "id": 1 }', 1],
        ['each key, however deep its value goes', '{ "a": 1, "b": { "c": [1, 2] }, "d": null }', 3],
        ['a key written twice as one variable', '{ "a": 1, "a": 2 }', 1],
        ['keys among comments', '// who\n{ "a": 1, /* the rest */ "b": 2 }', 2],
        ['keys with a trailing comma after them', '{ "a": 1, "b": 2, }', 2],
        ['the key of a value not written yet', '{ "a": 1, "b":', 2],
        ['the key left without its colon', '{ "a": 1, "b"', 2],
        ['the keys before a comma that has none after it', '{ "a": 1, ', 1],
        ['a template bare for a value, and the keys after it', '{ "a": {{count}}, "b": "x" }', 2],
        ['a template between quotes', '{ "a": "{{count}}", "b": "x" }', 2],
        ['the keys after a template left open', '{ "a": "{{x", "b": "y}}" }', 2],
        ['a template inside a name', '{ "{{key}}": 1 }', 1],
    ])('counts %s', (_what, text, count) => {
        expect(writtenVariables(text)).toBe(count);
    });

    it.each([
        ['an empty text', ''],
        ['blanks', '  \n '],
        ['an array', '[1, 2]'],
        ['an array of objects', '[{ "a": 1 }]'],
        ['a string', '"id"'],
        ['a number', '3'],
        ['text that is no JSON', 'hello'],
        ['a name without quotes', '{ id: 1 }'],
    ])('counts none for %s', (_what, text) => {
        expect(writtenVariables(text)).toBe(0);
    });
});
