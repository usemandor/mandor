import { describe, expect, it } from 'vitest';

import { readFiles as readAsyncapi } from '../src/asyncapi/import/read-files.js';
import { readFiles as readInsomnia } from '../src/insomnia/import/read-files.js';
import { readFiles as readOpenapi } from '../src/openapi/import/read-files.js';
import { readFiles as readPostman } from '../src/postman/import/read-files.js';

const BIG = '12345678901234567890';
const HUGE = '1e400';

async function written(read: typeof readOpenapi, path: string, text: string): Promise<string> {
    const { resources } = await read([{ path, text }], 'workspace');

    return JSON.stringify(resources);
}

const OPENAPI = `{"openapi":"3.1.0","info":{"title":"N","version":"1"},"paths":{"/m":{"post":{
"parameters":[{"name":"q","in":"query","schema":{"type":"integer","default":${BIG}}}],
"requestBody":{"content":{"application/json":{"schema":{"type":"object","properties":{
"id":{"type":"integer","minimum":${BIG}},"e":{"type":"number","example":${HUGE}}}}}}},
"responses":{"200":{"description":"ok","content":{"application/json":{"example":{"id":${BIG}}}}}}}}}}`;

const OPENAPI_YAML = `openapi: 3.1.0
info: { title: N, version: '1' }
paths:
  /m:
    post:
      requestBody:
        content:
          application/x-www-form-urlencoded:
            example: { id: ${BIG}, o: { n: ${BIG} } }
      responses:
        '200':
          description: ok
          content:
            application/json:
              example: ${BIG}
`;

describe('a number with more digits than a double keeps', () => {
    it('lands whole from an OpenAPI document in JSON', async () => {
        const said = await written(readOpenapi, 'a.json', OPENAPI);

        expect(said).toContain(`"value":"${BIG}"`);
        expect(said).toContain(`\\"id\\": ${BIG}`);
        expect(said).toContain(`\\"e\\": ${HUGE}`);
        expect(said).toContain(`\\"minimum\\":${BIG}`);
        expect(said).not.toContain('12345678901234567000');
    });

    it('lands whole from an OpenAPI document in YAML, in the rows of a form too', async () => {
        const said = await written(readOpenapi, 'a.yaml', OPENAPI_YAML);

        expect(said).toContain(`"key":"id","value":"${BIG}"`);
        expect(said).toContain(`\\"n\\": ${BIG}`);
        expect(said).not.toContain('12345678901234567000');
    });

    it('lands whole from a Postman collection, its GraphQL variables included', async () => {
        const collection = `{"info":{"name":"c","schema":"https://schema.getpostman.com/json/collection/v2.1.0/collection.json"},
"variable":[{"key":"id","value":${BIG}}],
"item":[{"name":"g","request":{"method":"POST","url":"http://a","body":{"mode":"graphql",
"graphql":{"query":"{a}","variables":{"id":${BIG}}}}}}]}`;
        const said = await written(readPostman, 'c.json', collection);

        expect(said).toContain(`\\"id\\": ${BIG}`);
        expect(said).not.toContain('12345678901234567000');
    });

    it('lands whole from the GraphQL body of Insomnia', async () => {
        const text = JSON.stringify({ query: '{a}', variables: { id: 0 } }).replace('0', BIG);
        const collection = JSON.stringify({
            _type: 'export',
            __export_format: 4,
            resources: [
                { _type: 'workspace', _id: 'w', name: 'w' },
                {
                    _type: 'request',
                    _id: 'r',
                    parentId: 'w',
                    name: 'g',
                    method: 'POST',
                    url: 'http://a',
                    body: { mimeType: 'application/graphql', text },
                },
            ],
        });
        const said = await written((files) => readInsomnia(files), 'i.json', collection);

        expect(said).toContain(`\\"id\\": ${BIG}`);
    });

    it('lands whole in the payload an AsyncAPI document promises', async () => {
        const document = `asyncapi: 3.0.0
info: { title: A, version: '1' }
channels:
  c:
    address: /c
    messages:
      m:
        payload: { type: object, properties: { id: { type: integer, default: ${BIG} } } }
operations:
  send:
    action: receive
    channel: { $ref: '#/channels/c' }
`;
        const said = await written(readAsyncapi, 'a.yaml', document);

        expect(said).toContain(`\\"id\\": ${BIG}`);
        expect(said).not.toContain('12345678901234567000');
    });
});
