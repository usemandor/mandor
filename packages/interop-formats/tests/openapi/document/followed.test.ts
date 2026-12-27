import { describe, expect, it } from 'vitest';

import { followed, propertiesOf, propertyNames } from '../../../src/openapi/document/followed.js';

const SCHEMA = {
    $ref: '#/$defs/Form',
    $defs: {
        Form: { properties: { file: { $ref: '#/$defs/File' }, note: { type: 'string' } } },
        File: { type: 'string', format: 'binary' },
        Loop: { $ref: '#/$defs/Loop' },
    },
};

describe('a node with its references followed', () => {
    it('is what the last one points at', () => {
        expect(followed({ $ref: '#/$defs/File' }, SCHEMA)).toEqual(SCHEMA.$defs.File);
        expect(followed({ $ref: 'other.yaml' }, SCHEMA)).toEqual({ $ref: 'other.yaml' });
    });

    it('stays where a loop closes', () => {
        expect(followed({ $ref: '#/$defs/Loop' }, SCHEMA)).toEqual({ $ref: '#/$defs/Loop' });
    });

    it('tells the properties of a schema kept among its definitions', () => {
        expect(propertyNames(SCHEMA)).toEqual(['file', 'note']);
        expect(propertiesOf(SCHEMA)('file')).toEqual({ type: 'string', format: 'binary' });
        expect(propertiesOf(SCHEMA)('gone')).toEqual({});
    });
});
