import { documentYamlOf } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { irToDocument } from '../../../src/openapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/openapi/import/document-to-interop.js';

function cite(name: string): { $ref: string } {
    return { $ref: `#/components/schemas/${name}` };
}

const MODELS = {
    'cite themselves': { B1: cite('B1') },
    'cite only each other': { B1: cite('B2'), B2: cite('B1') },
    'are a map of themselves': { B1: { type: 'object', additionalProperties: cite('B1') } },
};

describe.each(Object.entries(MODELS))('models that %s', (_, schemas) => {
    it('leave with no word of the sample and can be read again', async () => {
        const content = { 'application/json': { schema: cite('B1') } };
        const responses = { '200': { description: 'ok', content } };
        const post = { operationId: 'say', requestBody: { content }, responses };
        const text = JSON.stringify({
            openapi: '3.1.0',
            info: { title: 'Invented', version: '1' },
            paths: { '/said': { post } },
            components: { schemas },
        });
        const ir = await documentToInterop(text);
        const written = documentYamlOf(irToDocument(ir));

        expect(JSON.stringify(ir)).not.toContain('x-mandor-painted');
        expect(written).not.toContain('x-mandor-painted');
        await expect(documentToInterop(written)).resolves.toBeDefined();
    });
});
