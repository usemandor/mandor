import { parseDocument } from 'yaml';
import { describe, expect, it } from 'vitest';

import { parseYaml } from '../../src/yaml/parse-yaml.js';
import { timeBudget } from '../../../../tools/workspace/coverage-clock.mjs';

describe('reading a YAML text, its keys told apart (parse-yaml)', () => {
    it('reads a text with no key twice as the parser does', () => {
        const text = 'name: a\nlist:\n  - one: 1\n    two: 2\n';

        expect(parseYaml(text).toJS()).toEqual(parseDocument(text).toJS());
        expect(parseYaml(text).errors).toEqual([]);
    });

    /** Whoever reads the errors refuses the file as before: a key twice is the parser's error. */
    it('says a key held twice in any map, nested or flow, as the parser says it', () => {
        for (const text of ['a: 1\nb: 2\na: 3\n', 'x:\n  k: 1\n  k: 2\n', 'x: { k: 1, k: 2 }\n']) {
            const errors = parseYaml(text).errors;

            expect(errors.map((error) => error.code)).toEqual(['DUPLICATE_KEY']);
            expect(errors[0]?.pos[0]).toBe(parseDocument(text).errors[0]?.pos[0]);
        }
    });

    it('tells apart keys of the same text and another kind, as the parser does', () => {
        expect(parseYaml('1: a\n"1": b\n').errors).toEqual([]);
        expect(parseYaml('? [a]\n: 1\n? [a]\n: 2\n').errors).toEqual([]);
    });

    /** A console somebody writes to fails the test: a key that is a list is one the parser warns of. */
    it('keeps to itself what the parser only warns of', () => {
        expect(parseYaml('? [a, b]\n: 1\n').toJS()).toEqual({ '[ a, b ]': 1 });
    });

    /** A file comes down from an origin like any other: its size must not stop main. */
    it('reads a map of a hundred thousand keys in a few seconds at most', () => {
        const lines = Array.from({ length: 100_000 }, (_, index) => `  k${String(index)}: 1`);
        const started = performance.now();
        const document = parseYaml(`x:\n${lines.join('\n')}\n`);

        expect(document.errors).toEqual([]);
        expect(performance.now() - started).toBeLessThan(timeBudget(5_000));
    });
});
