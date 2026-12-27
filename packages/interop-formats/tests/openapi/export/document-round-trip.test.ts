import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { openapiFormat } from '../../../src/openapi/openapi-format.js';
import { importedWith } from '../../conformance/support/read-back.js';
import { errorsOf } from '../support/strictly-valid.js';

const WRITTEN = readFileSync(new URL('../fixtures/biblioteca.yaml', import.meta.url), 'utf8');

async function exportedAfterImport(text: string): Promise<Record<string, unknown>> {
    const { data } = await importedWith(openapiFormat, 'sync', [{ path: 'api.yaml', text }]);
    const codec = await openapiFormat.load();
    const [file] = codec.documentsOf(data);

    return file?.document ?? {};
}

describe('an OpenAPI document imported and exported again', () => {
    it('says the same operations, parameters, bodies, answers, headers, models and security', async () => {
        const document = await exportedAfterImport(WRITTEN);

        expect(document).toEqual(parse(WRITTEN));
        expect(await errorsOf(document)).toEqual([]);
    });
});
