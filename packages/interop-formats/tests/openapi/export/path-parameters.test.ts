import { describe, expect, it } from 'vitest';

import { asRecord, recordAt } from '@mandor/interop-core';
import { errorsOf } from '../support/strictly-valid.js';
import { requestItem, workspaceOf, writtenDocument } from '../support/workspace-round-trip.js';

function parametersIn(url: string, pathParams: Record<string, unknown>[] = []) {
    const document = writtenDocument(
        workspaceOf([requestItem('One', { method: 'GET', url, pathParams })]),
    );
    const [path] = Object.values(recordAt(document, 'paths'));

    return { document, parameters: recordAt(asRecord(path), 'get')['parameters'] };
}

describe('the parameters of a path written to OpenAPI', () => {
    it.each([
        ['as a param with a row', '/roles/:id', [{ key: 'id', value: '' }]],
        ['as a variable', '/roles/{{id}}', []],
    ])('declare each name of the path, %s', async (_name, url, rows) => {
        const { document, parameters } = parametersIn(url, rows);

        expect(parameters).toEqual([
            expect.objectContaining({
                name: 'id',
                in: 'path',
                required: true,
                schema: { type: 'string' },
            }),
        ]);
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('declare the names a row does not, and no row the path does not name', async () => {
        const { document, parameters } = parametersIn('/roles/{{role}}/users/:user', [
            { key: 'user', value: '7', schema: '{"type":"integer"}' },
            { key: 'gone', value: '1' },
        ]);

        expect(parameters).toEqual([
            expect.objectContaining({ name: 'user', schema: { type: 'integer' }, example: 7 }),
            expect.objectContaining({ name: 'role', schema: { type: 'string' } }),
        ]);
        await expect(errorsOf(document)).resolves.toEqual([]);
    });
});
