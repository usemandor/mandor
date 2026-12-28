import { documentYamlOf, recordAt } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { dropSamples } from '../../../src/openapi/export/drop-samples.js';
import { irToDocument } from '../../../src/openapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/openapi/import/document-to-interop.js';

const DOCUMENT = `
openapi: 3.1.0
info: { title: Tienda, version: 1.0.0 }
paths:
  /a:
    post:
      requestBody:
        content:
          application/json:
            schema: { type: object, properties: { n: { type: integer } } }
      responses:
        '200':
          description: ok
          content:
            application/json:
              schema: { type: object, properties: { id: { type: integer }, s: { type: string } } }
        '400':
          description: mal
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Fallo' }
        '404':
          $ref: '#/components/responses/NoEsta'
  /b:
    post:
      requestBody:
        content:
          application/x-www-form-urlencoded:
            schema: { type: object, properties: { v: { type: string } } }
      responses:
        '404':
          $ref: '#/components/responses/NoEsta'
components:
  schemas:
    Fallo: { type: object, properties: { code: { type: integer } } }
  responses:
    NoEsta:
      description: no está
      content:
        application/json:
          schema: { $ref: '#/components/schemas/Fallo' }
`;

async function exported(text: string): Promise<Record<string, unknown>> {
    return irToDocument(await documentToInterop(text));
}

describe('the examples nobody wrote', () => {
    it('writes none for a body or a response whose document showed none, and its schema', async () => {
        const text = documentYamlOf(await exported(DOCUMENT));

        expect(text).not.toMatch(/example/u);
        expect(text).toContain('$ref: "#/components/schemas/Fallo"');
    });

    it('writes the same document again after reading what it wrote', async () => {
        const first = documentYamlOf(await exported(DOCUMENT));

        expect(documentYamlOf(await exported(first))).toBe(first);
    });

    it('keeps an example somebody wrote, of the body and of the response', async () => {
        const written = DOCUMENT.replace(
            'schema: { type: object, properties: { n: { type: integer } } }',
            'schema: { type: object, properties: { n: { type: integer } } }\n            example: { n: 7 }',
        ).replace(
            'properties: { id: { type: integer }, s: { type: string } } }',
            'properties: { id: { type: integer }, s: { type: string } } }\n              example: { id: 9, s: hola }',
        );
        const operation = recordAt(
            recordAt(recordAt(await exported(written), 'paths'), '/a'),
            'post',
        );
        const sent = recordAt(
            recordAt(recordAt(operation, 'requestBody'), 'content'),
            'application/json',
        );
        const answered = recordAt(recordAt(operation, 'responses'), '200');

        expect(sent['example']).toEqual({ n: 7 });
        expect(recordAt(recordAt(answered, 'content'), 'application/json')['example']).toEqual({
            id: 9,
            s: 'hola',
        });
    });

    it('leaves a lone example with no schema, which no sample could say again', () => {
        const media = { example: { a: 1 } };
        const operation = { requestBody: { content: { 'application/json': media } } };

        dropSamples({ paths: { '/a': { post: operation } } });

        expect(media).toEqual({ example: { a: 1 } });
    });
});
