// `withReferenceAt`, with what it reads a text by: `json-tokens` and `schema-place`.

import { describe, expect, it } from 'vitest';

import { withReferenceAt } from '../../src/named-schemas/with-reference.js';

/** The text with a reference to `Money` written where `|` stands, read back as data. */
function written(marked: string): unknown {
    const offset = marked.indexOf('|');
    const text = marked.slice(0, offset) + marked.slice(offset + 1);

    return JSON.parse(withReferenceAt(text, offset, 'Money').text);
}

const MONEY = { $ref: 'Money' };

describe('writing a reference into a schema', () => {
    it('is the whole schema where nothing is written', () => {
        expect(written('|')).toEqual(MONEY);
        expect(written('  \n|')).toEqual(MONEY);
    });

    it('replaces the name being written', () => {
        expect(written('{"$ref": "Ca|rd"}')).toEqual(MONEY);
    });

    it('is the value that is missing', () => {
        expect(written('{"type": "array", "items": |}')).toEqual({ type: 'array', items: MONEY });
        expect(written('{"allOf": [|]}')).toEqual({ allOf: [MONEY] });
        expect(written('{"allOf": [true, |, false]}')).toEqual({
            allOf: [true, MONEY, false],
        });
    });

    it('goes into the object around, keeping what it says', () => {
        expect(written('{"properties": {"total": {|}}}')).toEqual({
            properties: { total: MONEY },
        });
        expect(written('|{"type": "object"}')).toEqual({ $ref: 'Money', type: 'object' });
        expect(written('{"type": "object"}|')).toEqual({ $ref: 'Money', type: 'object' });
        expect(written('{"$ref": "Card"|}')).toEqual(MONEY);
    });

    it('is a new field among properties, under a name nobody has', () => {
        expect(written('{"properties": {|}}')).toEqual({ properties: { money: MONEY } });
        expect(written('{"properties": {"money": true,| "a": true}}')).toEqual({
            properties: { money2: MONEY, money: true, a: true },
        });
        expect(written('{"properties": {"properties": {|}}}')).toEqual({
            properties: { properties: MONEY },
        });
    });

    it('is put at the caret where the text is not an object', () => {
        expect(written('[|]')).toEqual([MONEY]);
    });

    it('takes the place of a schema that is `true` or `false`, wherever the caret is', () => {
        expect(written('|true')).toEqual(MONEY);
        expect(written('tr|ue')).toEqual(MONEY);
        expect(written('false|')).toEqual(MONEY);
        expect(written('{"additionalProperties": fal|se}')).toEqual({
            additionalProperties: MONEY,
        });
        expect(written('{"properties": {"a": tr|ue}}')).toEqual({ properties: { a: MONEY } });
        expect(written('{"allOf": [tr|ue]}')).toEqual({ allOf: [MONEY] });
    });

    it('leaves a boolean that is no schema, and writes into the object around', () => {
        expect(written('{"uniqueItems": tr|ue}')).toEqual({ $ref: 'Money', uniqueItems: true });
        expect(written('{"const": fal|se}')).toEqual({ $ref: 'Money', const: false });
    });

    it('writes into the schema around when a value that is data is missing', () => {
        const { text } = withReferenceAt('{"default": }', 12, 'Money');

        expect(text).toContain('"$ref": "Money"');
        expect(text).toMatch(/"default":\s*\}/u);
    });

    it('writes nothing where a key written twice would take it elsewhere', () => {
        for (const first of ['1', '{"b": {}}']) {
            const text = `{"properties": ${first}, "properties": {"b": {}}}`;
            const offset = text.lastIndexOf('{}') + 1;

            expect(withReferenceAt(text, offset, 'Money')).toEqual({ text, caret: offset });
        }
    });

    it('takes a lone boolean for the schema from outside it too', () => {
        expect(withReferenceAt('  true\n', 0, 'Money').text).toBe('  { "$ref": "Money" }\n');
    });

    it('writes a name where a discriminator maps to one, and nothing else into it', () => {
        expect(written('{"discriminator": {"mapping": {"a": |}}}')).toEqual({
            discriminator: { mapping: { a: 'Money' } },
        });
        expect(written('{"discriminator": {"mapping": {"a": "Ca|rd"}}}')).toEqual({
            discriminator: { mapping: { a: 'Money' } },
        });
        expect(written('{"discriminator": {"mapping": {|}}}')).toEqual({
            $ref: 'Money',
            discriminator: { mapping: {} },
        });
        expect(written('{"discriminator": {"propertyName": "k"|}}')).toEqual({
            $ref: 'Money',
            discriminator: { propertyName: 'k' },
        });
    });

    it('takes the place of a loose value that is no schema yet, whole', () => {
        for (const loose of ['"Pe|dido"', '12|3', 'nu|ll', 'ob|j']) {
            expect(written(loose)).toEqual(MONEY);
        }
    });

    it('never splits what is written', () => {
        expect(written('{"description": "a:|,"}')).toEqual({ $ref: 'Money', description: 'a:,' });
        expect(withReferenceAt('[12]', 2, 'Money').text).toContain('12');
        expect(withReferenceAt('one two', 5, 'Money').text).toContain('one two');
        expect(withReferenceAt('{ // a: \n}', 8, 'Money').text).toContain('// a: \n');
    });

    it('says where the caret goes: right after the name it wrote', () => {
        for (const marked of [
            '|',
            '{"$ref": "Ca|rd"}',
            '{"$ref": "Ca|',
            '{"type": "array", "items": |}',
            '{"properties": {"total": {|}}}',
            '{"discriminator": {"mapping": {"a": |}}}',
            'tr|ue',
            '"Pe|dido"',
            '[|]',
        ]) {
            const offset = marked.indexOf('|');
            const source = marked.slice(0, offset) + marked.slice(offset + 1);
            const { text, caret } = withReferenceAt(source, offset, 'Money');

            expect(text.slice(0, caret)).toMatch(/Money"?$/u);
        }
    });
});
