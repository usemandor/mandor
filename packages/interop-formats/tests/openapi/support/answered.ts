import { documentYamlOf, type InteropResponseExample } from '@mandor/interop-core';

import { irToDocument } from '../../../src/openapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/openapi/import/document-to-interop.js';
import { recordAt } from '../../../src/openapi/document/node-access.js';

import { documentOf, httpOf, operationOf } from './paths-document.js';

/** A saved answer as the tests want it, ready for one field to change. */
export function exampleOf(overrides: Partial<InteropResponseExample> = {}): InteropResponseExample {
    return {
        name: '200',
        status: '200',
        contentType: 'application/json',
        body: '{"id":1}',
        ...overrides,
    };
}

/** The document of one operation that answers with these examples. */
export function documentAnswering(...responses: InteropResponseExample[]) {
    return irToDocument(documentOf({ operations: [operationOf({ http: httpOf({ responses }) })] }));
}

/** The responses that document writes, by key. */
export function responsesIn(document: Record<string, unknown>): Record<string, unknown> {
    const operation = recordAt(recordAt(recordAt(document, 'paths'), '/pets'), 'get');

    return recordAt(operation, 'responses');
}

/** The examples an import reads out of a document, and the document it writes again. */
export async function roundTripped(document: Record<string, unknown>) {
    const ir = await documentToInterop(documentYamlOf(document));

    return {
        examples: ir.operations[0]?.http?.responses ?? [],
        again: irToDocument(ir),
    };
}
