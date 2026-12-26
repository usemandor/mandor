import { describe, expect, it } from 'vitest';

import { documentGroups } from '../../src/import/lib/document-groups.js';
import { documentLines, documentName } from '../../src/import/lib/document-lines.js';

import { importRow } from '../support/import-rows.js';

const rows = [
    importRow('Catálogo'),
    importRow('Pagos'),
    importRow('roto', { state: 'unreadable', problem: { code: 'unknown' } }),
    importRow('lento', { state: 'reading' }),
];
const byId = Object.fromEntries(rows.map((row) => [row.id, row]));

function lines(filter: string) {
    return documentLines(documentGroups(rows, ['Postman']), byId, filter).map(
        ({ kind, id, level, documents }) => ({ kind, id, level, documents }),
    );
}

describe('the lines of the list of documents (document-lines)', () => {
    it('calls a document by its file until it is read, and when it cannot be', () => {
        expect(documentName(importRow('api', { state: 'reading' }))).toBe('api.json');
        expect(documentName(importRow('api', { state: 'unreadable' }))).toBe('api.json');
        expect(documentName(importRow('api'))).toBe('api');
    });

    it('puts each group under its head, and only what can be imported is marked by a line', () => {
        expect(lines('')).toEqual([
            {
                kind: 'format',
                id: 'format:Postman',
                level: 1,
                documents: ['Catálogo', 'Pagos'],
            },
            { kind: 'document', id: 'Catálogo', level: 2, documents: ['Catálogo'] },
            { kind: 'document', id: 'Pagos', level: 2, documents: ['Pagos'] },
            { kind: 'document', id: 'lento', level: 1, documents: ['lento'] },
        ]);
    });

    it('keeps the names holding what was typed, whatever the case and the accents', () => {
        expect(lines('CATALOGO').map((line) => line.id)).toEqual(['format:Postman', 'Catálogo']);
        expect(lines('zzz')).toEqual([]);
    });

    it('keeps the head of a format standing for the documents the filter hides', () => {
        expect(lines('pag')[0]?.documents).toEqual(['Catálogo', 'Pagos']);
    });
});
