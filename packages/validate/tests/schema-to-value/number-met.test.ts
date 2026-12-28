import { beforeAll, describe, expect, it } from 'vitest';

import { loadSchemaChecker } from '../../src/schema-checker/schema-checker.js';
import { numberMet } from '../../src/schema-to-value/number-met.js';
import { schemaToValue } from '../../src/schema-to-value/schema-to-value.js';
import { refusedSamples } from '../support/refused-samples.js';

beforeAll(async () => {
    await loadSchemaChecker();
});

function half(): number {
    return 0.5;
}

describe('the number of a sample', () => {
    it.each([0.01, 0.1, 0.001, 0.05, 0.25])(
        'writes a multiple of %s with no float noise',
        (step) => {
            const schema = JSON.stringify({ type: 'number', minimum: 0, multipleOf: step });
            const written = Array.from({ length: 200 }, (_, seed) =>
                schemaToValue(schema, { seed }),
            );
            const places = (String(step).split('.')[1] ?? '').length;

            expect(written.filter((text) => (text.split('.')[1] ?? '').length > places)).toEqual(
                [],
            );
        },
    );

    it.each<[string, object]>([
        ['a floor in Unix seconds', { type: 'integer', minimum: 1_600_000_000 }],
        ['a floor in milliseconds', { type: 'integer', minimum: 1_700_000_000_000 }],
        ['an open floor', { type: 'number', exclusiveMinimum: 1e9 }],
        ['a ceiling far below zero', { type: 'integer', maximum: -1_000_000_000 }],
        ['a floor no type stands beside', { minimum: 2_000_000_000 }],
        ['a narrow open range', { type: 'number', exclusiveMinimum: 0, exclusiveMaximum: 1e-9 }],
        ['a whole number of a broken step', { type: 'integer', multipleOf: 1.5, minimum: 1 }],
    ])('meets %s', (_name, schema) => {
        expect(refusedSamples(schema)).toEqual([]);
    });

    it.each<[string, Record<string, unknown>]>([
        ['a const', { const: 7 }],
        ['a list of values', { enum: [7] }],
        ['an example', { examples: [7] }],
        ['a default', { default: 7 }],
    ])('leaves what %s names as written', (_name, schema) => {
        expect(numberMet(7, { ...schema, minimum: 100 }, half)).toBe(7);
    });

    it('reads the boolean exclusive ends of OpenAPI 3.0', () => {
        const schema = { type: 'integer', minimum: 3, exclusiveMinimum: true, maximum: 5 };

        expect(numberMet(3, { ...schema, exclusiveMaximum: true }, half)).toBe(4);
    });
});

describe('the ends of a number drawn anew', () => {
    function zero(): number {
        return 0;
    }

    it.each<[string, Record<string, unknown>, number, number]>([
        ['the exclusive end that is the tighter', { minimum: 3, exclusiveMinimum: 3 }, 3, 4],
        ['the bound that is the tighter', { minimum: 5, exclusiveMinimum: 1 }, 1, 5],
        ['an exclusive end alone', { exclusiveMaximum: 0, minimum: -1 }, 5, -1],
        ['no end at all', { multipleOf: 7 }, 3, -994],
    ])('keeps to %s', (_name, schema, drawn, met) => {
        expect(numberMet(drawn, { type: 'integer', ...schema }, zero)).toBe(met);
    });

    it('takes the middle where the draw lands on an end left out', () => {
        const schema = { type: 'number', exclusiveMinimum: 0, maximum: 1 };

        expect(numberMet(7, schema, zero)).toBe(0.5);
    });
});
