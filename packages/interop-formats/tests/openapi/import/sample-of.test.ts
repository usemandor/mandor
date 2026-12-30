import { describe, expect, it } from 'vitest';

import { documentToInterop } from '../../../src/openapi/import/document-to-interop.js';
import { requestBodyOf } from '../../../src/openapi/import/map-request-body.js';
import { ANSWERED, sampleOf } from '../../../src/openapi/import/sample-of.js';
import { loopingDocument } from '../support/looping-document.js';

const NODE = {
    type: 'object',
    properties: { name: { type: 'string' }, child: { $ref: '#/components/schemas/Node' } },
};
const ROOT = { openapi: '3.0.3', components: { schemas: { Node: NODE } } };

function sizeOfSamples(operations: Awaited<ReturnType<typeof documentToInterop>>): number {
    return operations.operations.reduce((size, { http }) => {
        const answers = http?.responses.map((each) => each.body.length) ?? [];

        return (
            size + answers.reduce((sum, each) => sum + each, http?.requestBody?.value.length ?? 0)
        );
    }, 0);
}

describe('a sample made from a schema of the document', () => {
    it('gives none where the schema points outside the document', () => {
        const followed = { schema: { $ref: 'https://example.com/a.json' }, root: {} };

        expect(sampleOf(followed, undefined, ANSWERED)).toBeUndefined();
    });

    it('writes a model that cites itself only once in XML too', () => {
        const media = { schema: { $ref: '#/components/schemas/Node' } };
        const written = {
            named: () => undefined,
            schema: () => media.schema,
            header: () => undefined,
            root: ROOT,
        };
        const made = requestBodyOf(
            { requestBody: { content: { 'application/xml': media } } },
            ROOT,
            written,
        );

        expect(made?.value).toBe('<Node>\n  <name>string</name>\n</Node>');
    });

    it.each([
        [40, 10],
        [120, 25],
    ])('stays short for %i models in one loop', async (models, count) => {
        const document = await documentToInterop(loopingDocument(models, count));

        expect(document.operations).toHaveLength(count);
        expect(sizeOfSamples(document)).toBeLessThan(count * models * 2000);
    });
});
