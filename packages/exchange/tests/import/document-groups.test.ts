import { describe, expect, it } from 'vitest';

import { documentGroups } from '../../src/import/lib/document-groups.js';
import { importRow } from '../support/import-rows.js';

const FORMATS = ['OpenAPI', 'Postman'];

describe('the groups of the list of documents', () => {
    it('puts the broken ones first and then the formats in the order of the app', () => {
        const rows = [
            importRow('a'),
            importRow('b', { state: 'unreadable', format: null }),
            importRow('c', { format: 'OpenAPI' }),
        ];

        expect(documentGroups(rows, FORMATS)).toEqual([
            { kind: 'unreadable', ids: ['b'] },
            { kind: 'format', format: 'OpenAPI', ids: ['c'] },
            { kind: 'format', format: 'Postman', ids: ['a'] },
        ]);
    });

    it('lists what holds values after the collections of its format', () => {
        const rows = [
            importRow('globals', { holds: 'globals' }),
            importRow('environment', { holds: 'environment' }),
            importRow('second'),
            importRow('first'),
        ];

        expect(documentGroups(rows, FORMATS)).toEqual([
            {
                kind: 'format',
                format: 'Postman',
                ids: ['second', 'first', 'environment', 'globals'],
            },
        ]);
    });

    it('keeps the unread at the end and holds the broken ones back until all is read', () => {
        const rows = [
            importRow('a', { state: 'reading', format: null }),
            importRow('b', { state: 'unreadable', format: null }),
            importRow('c'),
        ];

        expect(documentGroups(rows, FORMATS)).toEqual([
            { kind: 'format', format: 'Postman', ids: ['c'] },
            { kind: 'reading', ids: ['a'] },
        ]);
    });

    it('lists a format the app does not name, and leaves out what is already on its way', () => {
        const rows = [
            importRow('a', { format: 'Mandor', holds: 'workspace' }),
            importRow('b', { state: 'waiting' }),
            importRow('c', { state: 'done' }),
        ];

        expect(documentGroups(rows, FORMATS)).toEqual([
            { kind: 'format', format: 'Mandor', ids: ['a'] },
        ]);
    });
});
