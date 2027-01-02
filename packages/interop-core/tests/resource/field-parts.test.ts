import {
    connectionFieldsSchema,
    graphqlRequestItemSchema,
    grpcMessageItemSchema,
    messageItemSchema,
    requestItemSchema,
    socketIoMessageItemSchema,
} from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { partOfField } from '../../src/resource/field-parts.js';
import { PART_CODES } from '../../src/resource/part-names.js';

/** What the file of a connection says of the app and not of the connection. */
const OF_THE_APP: ReadonlySet<string> = new Set(['id', 'origin']);

const FIELDS = [
    'tags',
    ...[
        requestItemSchema.in,
        graphqlRequestItemSchema.in,
        messageItemSchema,
        socketIoMessageItemSchema,
        grpcMessageItemSchema,
        connectionFieldsSchema,
    ].flatMap(({ shape }) => Object.keys(shape)),
].filter((field) => !OF_THE_APP.has(field));

describe('the part each field is told as', () => {
    it('has a name for every field a file of a request, a message or a connection holds', () => {
        expect(FIELDS.filter((field) => partOfField(field) === 'other')).toEqual([]);
        expect(FIELDS.map(partOfField).filter((part) => !PART_CODES.includes(part))).toEqual([]);
    });

    it('tells a key written by hand as one more thing, never by itself', () => {
        expect(partOfField('x-notes')).toBe('other');
        expect(partOfField('constructor')).toBe('other');
    });
});
