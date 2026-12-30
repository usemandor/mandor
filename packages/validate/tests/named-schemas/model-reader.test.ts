import { describe, expect, it } from 'vitest';

import { draftCalledBy, loopsByName, modelReader } from '../../src/named-schemas/model-reader.js';

const DRAFT = 'https://json-schema.org/draft/2020-12/schema';

function readerOf(models: Record<string, string>) {
    return modelReader(new Map(Object.entries(models)));
}

describe('reading each named model once (model-reader)', () => {
    it('keeps what a model calls and what of it applies in place', () => {
        const read = readerOf({
            Order: '{"allOf":[{"$ref":"Base"}],"properties":{"buyer":{"$ref":"Client"}}}',
        });

        expect(read('Order')).toMatchObject({ calls: ['Base', 'Client'], inPlace: ['Base'] });
        expect(read('Order')).toBe(read('Order'));
    });

    it('says nothing of a model that is not there or is no schema', () => {
        const read = readerOf({ Broken: '{', Always: 'true', Text: '"x"' });

        expect(read('Missing')).toBeUndefined();
        expect(read('Broken')).toBeUndefined();
        expect(read('Text')).toBeUndefined();
        expect(read('Always')).toMatchObject({ calls: [], inPlace: [] });
    });

    it('takes the draft of the nearest model that declares one', () => {
        const read = readerOf({
            Order: '{"properties":{"buyer":{"$ref":"Client"}}}',
            Client: `{"$schema":"${DRAFT}","properties":{"order":{"$ref":"Order"}}}`,
        });

        expect(draftCalledBy(['Order'], read)).toBeDefined();
        expect(draftCalledBy(['Missing'], read)).toBeUndefined();
    });

    it('calls a loop only what reaches itself without moving into the value', () => {
        const read = readerOf({
            One: '{"allOf":[{"$ref":"Two"}]}',
            Two: '{"allOf":[{"$ref":"One"}]}',
            Tree: '{"properties":{"child":{"$ref":"Tree"}}}',
        });

        expect(loopsByName('One', read)).toBe(true);
        expect(loopsByName('Tree', read)).toBe(false);
    });
});
