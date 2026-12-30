import { describe, expect, it } from 'vitest';

import { refusesText } from '../../src/root-text/refuses-text.js';

describe('a schema no text could meet (refusesText)', () => {
    it.each([
        ['an object', '{"type":"object","properties":{"id":{"type":"integer"}}}'],
        ['an array', '{"type":"array"}'],
        ['a list of types without text', '{"type":["object","null"]}'],
        ['one reached by a reference', '{"$ref":"#/$defs/Pet","$defs":{"Pet":{"type":"object"}}}'],
        ['one whose every part asks an object', '{"allOf":[{"type":"object"},{"required":["a"]}]}'],
        ['a choice of objects', '{"oneOf":[{"type":"object"},{"type":"array"}]}'],
        ['a number constant', '{"const":3}'],
        ['a list of numbers', '{"enum":[1,2]}'],
    ])('is %s', (_name, schema) => {
        expect(refusesText(schema)).toBe(true);
    });

    it.each([
        ['a string', '{"type":"string","pattern":"^a"}'],
        ['a list of types with text', '{"type":["object","string"]}'],
        ['one that names no type', '{"properties":{"id":{}}}'],
        ['a choice with a branch of text', '{"anyOf":[{"type":"object"},{"type":"string"}]}'],
        ['a choice with a free branch', '{"anyOf":[true,{"type":"object"}]}'],
        ['a list with a text in it', '{"enum":[1,"a"]}'],
        ['one that calls itself and names no type', '{"$ref":"#"}'],
        ['a boolean schema', 'true'],
    ])('is not %s', (_name, schema) => {
        expect(refusesText(schema)).toBe(false);
    });
});
