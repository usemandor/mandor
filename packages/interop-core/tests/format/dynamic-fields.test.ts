import { describe, expect, it } from 'vitest';

import {
    mandorDynamic,
    withDynamicFields,
    withTheirDynamics,
} from '../../src/format/dynamic-fields.js';
import { degradation } from '../../src/resource/degradation.js';

describe('the dynamic variables of the fields of a resource', () => {
    it.each([
        ['{{$guid}}', '{{$uuid}}'],
        ['{{$randomUUID}}', '{{$uuid}}'],
        ['{{$timestamp}}', '{{$timestamp}}'],
        ['{{$isoTimestamp}}', '{{$isoTimestamp}}'],
        ['{{$uuid}}', '{{$uuid}}'],
        ['{{$randomInt}}', '{{$randomInt}}'],
        ['id-{{$guid}}-{{$guid}}', 'id-{{$uuid}}-{{$uuid}}'],
        ['{{plain}}', '{{plain}}'],
    ])('rewrites %s as %s', (from, to) => {
        expect(withDynamicFields({ url: from })).toEqual({ fields: { url: to }, notes: [] });
    });

    it('names a variable it does not know once, in order, and leaves it as text', () => {
        const url = '{{$randomColor}} {{$guid}} {{$randomName}} {{$randomColor}}';

        expect(withDynamicFields({ url })).toEqual({
            fields: { url: '{{$randomColor}} {{$uuid}} {{$randomName}} {{$randomColor}}' },
            notes: [
                degradation('dynamicVariableUnsupported', { name: '$randomColor' }),
                degradation('dynamicVariableUnsupported', { name: '$randomName' }),
            ],
        });
    });

    it('goes through arrays and plain objects, and leaves the rest as it is', () => {
        const body = { a: ['{{$guid}}', 1, null, { b: '{{$timestamp}}' }], c: true };

        expect(withDynamicFields({ body }).fields).toEqual({
            body: { a: ['{{$uuid}}', 1, null, { b: '{{$timestamp}}' }], c: true },
        });
    });
});

describe('withDynamicFields', () => {
    it('maps the fields and says what it could not, but never touches the scripts', () => {
        const scripts = { onResponse: { source: '{{$guid}}' } };
        const mapped = withDynamicFields({ url: '{{$guid}}/{{$nope}}', scripts });

        expect(mapped.fields).toEqual({ url: '{{$uuid}}/{{$nope}}', scripts });
        expect(mapped.notes).toEqual([
            degradation('dynamicVariableUnsupported', { name: '$nope' }),
        ]);
        expect(withDynamicFields({ url: 'x' }).fields).toEqual({ url: 'x' });
    });
});

describe('withTheirDynamics', () => {
    it('names a UUID as they do, everywhere but in the scripts', () => {
        const document = { url: '{{$uuid}}', rows: ['{{$uuid}}', 1], event: ['{{$uuid}}'] };

        expect(withTheirDynamics(document)).toEqual({
            url: '{{$guid}}',
            rows: ['{{$guid}}', 1],
            event: ['{{$uuid}}'],
        });
    });

    it('leaves the braces a backslash keeps literal as they are written', () => {
        expect(withTheirDynamics({ url: '\\{{$uuid}} C:\\\\{{$uuid}}' })).toEqual({
            url: '\\{{$uuid}} C:\\\\{{$guid}}',
        });
    });
});

describe('mandorDynamic', () => {
    it.each([
        ['$guid', '{{$uuid}}'],
        ['$randomEmail', '{{$randomEmail}}'],
    ])('writes the reference of %s as %s', (name, reference) => {
        expect(mandorDynamic(name)).toBe(reference);
    });

    it('has none for a name Mandor does not compute', () => {
        expect(mandorDynamic('$randomColor')).toBeUndefined();
    });
});
