import { describe, expect, it } from 'vitest';

import { samplesOfTexts, textOfSample } from '../../../src/asyncapi/document/payload-samples.js';

describe('the samples a message says', () => {
    it('are the values of its JSON texts, one per example', () => {
        expect(samplesOfTexts(['{"id":1}', 'null', '"hola"'], 'json')).toEqual({
            examples: [{ payload: { id: 1 } }, { payload: null }, { payload: 'hola' }],
        });
    });

    it('are the strings a text and a binary payload are', () => {
        expect(samplesOfTexts(['{{saludo}}'], 'text')).toEqual({
            examples: [{ payload: '{{saludo}}' }],
        });
        expect(samplesOfTexts(['AAEC'], 'binary')).toEqual({ examples: [{ payload: 'AAEC' }] });
    });

    it('leave beside them the text no example can say as it is', () => {
        expect(samplesOfTexts(['{ "id": {{id}} }'], 'json')).toEqual({
            'x-mandor-payload': '{ "id": {{id}} }',
        });
        expect(samplesOfTexts(['{"id":9223372036854775807}', '{"id":1}'], 'json')).toEqual({
            examples: [{ payload: { id: 1 } }],
            'x-mandor-payload': '{"id":9223372036854775807}',
        });
    });

    it('say the example and leave its text beside when reading it would write another', () => {
        expect(samplesOfTexts(['{"precio": 10.00}'], 'json')).toEqual({
            examples: [{ payload: { precio: 10 } }],
            'x-mandor-payload': '{"precio": 10.00}',
        });
        expect(samplesOfTexts(['{"b":1,"1":2}'], 'json')).toHaveProperty('x-mandor-payload');
        expect(samplesOfTexts(['"{ no soy un objeto"'], 'json')).toEqual({
            examples: [{ payload: '{ no soy un objeto' }],
            'x-mandor-payload': '"{ no soy un objeto"',
        });
    });

    it('leave nothing beside them for the spaces between their words, only for those in a string', () => {
        expect(samplesOfTexts(['{ "a" :\t[ 1, "b  \\" c" ]\n}'], 'json')).toEqual({
            examples: [{ payload: { a: [1, 'b  " c'] } }],
        });
    });

    it('are none when the message has none', () => {
        expect(samplesOfTexts([], 'json')).toEqual({});
    });
});

describe('the text of a payload', () => {
    it('is its JSON over several lines, with the quotes of a string', () => {
        expect(textOfSample({ id: 1 }, 'json')).toBe('{\n  "id": 1\n}');
        expect(textOfSample('hola', 'json')).toBe('"hola"');
    });

    it('is the example itself when it was shipped as the text of an object or a list', () => {
        expect(textOfSample('{ "id": {{id}} }', 'json')).toBe('{ "id": {{id}} }');
        expect(textOfSample(' [1]', 'json')).toBe(' [1]');
    });

    it('is the string itself where the payload is text or binary', () => {
        expect(textOfSample('hola', 'text')).toBe('hola');
        expect(textOfSample({ id: 1 }, 'text')).toBe('{\n  "id": 1\n}');
        expect(textOfSample('AAEC', 'binary')).toBe('AAEC');
    });
});
