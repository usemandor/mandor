import { describe, expect, it } from 'vitest';

import { withReferenceAt } from '../../src/named-schemas/with-reference.js';

/** The text with a reference to `Money` written where `|` stands, read back as data. */
function written(marked: string): unknown {
    const offset = marked.indexOf('|');
    const text = marked.slice(0, offset) + marked.slice(offset + 1);

    return JSON.parse(withReferenceAt(text, offset, 'Money'));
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
});
