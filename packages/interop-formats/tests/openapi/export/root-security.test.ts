import { documentYamlOf, recordAt } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { irToDocument } from '../../../src/openapi/export/interop-to-document.js';
import { withRootSecurity } from '../../../src/openapi/export/root-security.js';
import { documentToInterop } from '../../../src/openapi/import/document-to-interop.js';
import { operationOf } from '../support/paths-document.js';

const DOCUMENT = `
openapi: 3.1.0
info: { title: Tienda, version: 1.0.0 }
paths:
  /a:
    get: { security: [{ bearerAuth: [] }], responses: { '200': { description: ok } } }
  /b:
    get: { security: [{ bearerAuth: [] }], responses: { '200': { description: ok } } }
  /login:
    post: { responses: { '200': { description: ok } } }
components:
  securitySchemes:
    bearerAuth: { type: http, scheme: bearer }
    other: { type: http, scheme: basic }
`;

async function exported(text: string): Promise<Record<string, unknown>> {
    return irToDocument(await documentToInterop(text));
}

function operation(document: Record<string, unknown>, path: string, method: string) {
    return recordAt(recordAt(recordAt(document, 'paths'), path), method);
}

describe('the security every operation shares', () => {
    it('is said once, and an operation without auth says it asks for none', async () => {
        const document = await exported(DOCUMENT);

        expect(document['security']).toEqual([{ bearerAuth: [] }]);
        expect(operation(document, '/a', 'get')['security']).toBeUndefined();
        expect(operation(document, '/login', 'post')['security']).toEqual([]);
    });

    it('writes the same document again after reading what it wrote', async () => {
        const first = documentYamlOf(await exported(DOCUMENT));

        expect(documentYamlOf(await exported(first))).toBe(first);
    });

    it('is counted among the operations that travel HTTP alone', async () => {
        const read = await documentToInterop(DOCUMENT);
        const spoken = operationOf({ name: 'spoken', http: undefined });
        const model = withRootSecurity({ ...read, operations: [...read.operations, spoken] });

        expect(model.defaultSecurity).toEqual(withRootSecurity(read).defaultSecurity);
        expect(model.operations.at(-1)).toBe(spoken);
    });

    it('leaves alone a model whose operations ask for different ones', async () => {
        const model = await documentToInterop(
            DOCUMENT.replace(
                '/b:\n    get: { security: [{ bearerAuth',
                '/b:\n    get: { security: [{ other',
            ),
        );

        expect(withRootSecurity(model)).toBe(model);
    });
});
