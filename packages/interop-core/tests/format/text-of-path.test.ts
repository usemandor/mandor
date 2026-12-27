import { describe, expect, it } from 'vitest';

import { documentJsonOf } from '../../src/format/document-json.js';
import { documentYamlOf } from '../../src/format/document-yaml.js';
import { textOfPath } from '../../src/format/text-of-path.js';

const DOCUMENT = { openapi: '3.1.0', info: { title: 'Tienda', version: '1.0.0' } };

describe('how a document is written into a file', () => {
    it('is JSON into a .json file, with its keys in the order of the document', () => {
        const textOf = textOfPath({ textOf: documentYamlOf, jsonOf: documentJsonOf }, 'a/API.JSON');

        expect(textOf(DOCUMENT)).toBe(`${JSON.stringify(DOCUMENT, null, 2)}\n`);
    });

    it('is what the format writes into any other file, and into none', () => {
        const codec = { textOf: documentYamlOf, jsonOf: documentJsonOf };

        for (const path of ['api.yaml', 'api.yml', 'api', null]) {
            expect(textOfPath(codec, path)(DOCUMENT)).toContain('openapi: 3.1.0');
        }
    });

    it('stays as the format writes it when the format has no JSON', () => {
        const textOf = textOfPath({ textOf: documentYamlOf }, 'api.json');

        expect(textOf(DOCUMENT)).toContain('openapi: 3.1.0');
    });
});
