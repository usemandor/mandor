import { describe, expect, it } from 'vitest';

import { withOwnFormats } from '../../src/schema-checker/checker-formats.js';

import { issuesOf } from '../support/issues-of.js';

/** The keywords a value is refused by under one format. */
function refusedAs(format: string, value: unknown): string[] {
    return issuesOf({ format }, value).map((issue) => issue.keyword);
}

describe('the formats an empty text does not meet', () => {
    it.each([
        'date',
        'date-time',
        'time',
        'email',
        'idn-email',
        'hostname',
        'idn-hostname',
        'ipv4',
        'ipv6',
        'uri',
        'iri',
        'url',
        'uuid',
    ])('refuses an empty %s', (format) => {
        expect(refusedAs(format, '')).toEqual(['format']);
    });

    it.each([
        'uri-reference',
        'iri-reference',
        'uri-template',
        'json-pointer',
        'regex',
        'password',
    ])('takes an empty %s, which the format allows', (format) => {
        expect(refusedAs(format, '')).toEqual([]);
    });

    it('says so in a draft 4 schema too', () => {
        const schema = { $schema: 'http://json-schema.org/draft-04/schema#', format: 'email' };

        expect(issuesOf(schema, '').map((issue) => issue.keyword)).toEqual(['format']);
    });
});

describe('the formats OpenAPI names', () => {
    it.each([
        ['int32', 2_147_483_648],
        ['int32', -2_147_483_649],
        ['int32', 1.5],
        ['int64', 1.5],
        ['int64', 1e19],
        ['byte', '%%'],
        ['byte', 'a'],
        ['byte', 'ab-_'],
    ])('refuses as %s the value %s', (format, value) => {
        expect(refusedAs(format, value)).toEqual(['format']);
    });

    it.each([
        ['int32', 2_147_483_647],
        ['int32', -2_147_483_648],
        ['int32', 'twelve'],
        // The largest int64 reads back as the next double up.
        ['int64', JSON.parse('9223372036854775807') as number],
        ['int64', JSON.parse('-9223372036854775808') as number],
        ['byte', ''],
        ['byte', 'aG9sYQ=='],
        ['byte', 12],
    ])('takes as %s the value %s', (format, value) => {
        expect(refusedAs(format, value)).toEqual([]);
    });
});

describe('withOwnFormats', () => {
    it('keeps the formats it is given beside the ones it adds', () => {
        const given = () => undefined;
        const formats = withOwnFormats({ regex: given, uri: given });

        expect(formats['regex']).toBe(given);
        expect(Object.keys(formats)).toEqual(expect.arrayContaining(['byte', 'int32', 'int64']));
    });
});
