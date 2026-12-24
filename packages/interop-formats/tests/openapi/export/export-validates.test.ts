import { documentYamlOf, workspaceToIr, type WorkspaceData } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { parseOpenapiDocument } from '../../../src/openapi/document/parse-openapi-document.js';
import { irToDocument } from '../../../src/openapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/openapi/import/document-to-interop.js';
import { heldDocumentOf } from '../support/held-document.js';
import { fixtureText } from '../support/fixture-text.js';
import { SYNC_WORKSPACE as BRUNO_SAMPLE } from '../../bruno/support/sample-workspace.js';
import { FULL_SYNC_WORKSPACE } from '../../conformance/full-sync-workspace.js';
import { OFFICIAL_SAMPLE } from '../../conformance/official/sample-workspace.js';
import { SYNC_WORKSPACE as INSOMNIA_SAMPLE } from '../../insomnia/support/sample-workspace.js';
import { SYNC_WORKSPACE } from '../../mandor/support/sample-workspace.js';
import { SYNC_WORKSPACE as POSTMAN_SAMPLE } from '../../postman/support/sample-workspace.js';

describe('the document the export writes, as a reader of the format receives it', () => {
    it('validates as the OpenAPI document of the workspace it describes', async () => {
        const text = documentYamlOf(irToDocument(heldDocumentOf()));

        await expect(parseOpenapiDocument(text)).resolves.toBeTruthy();
    });

    it('validates as the OpenAPI document a 3.0 import describes', async () => {
        const document = await documentToInterop(fixtureText('petstore-3.0.json'));
        const text = documentYamlOf(irToDocument(document));

        await expect(parseOpenapiDocument(text)).resolves.toBeTruthy();
    });

    /** Only Request writes this format: a Realtime sample has no request to describe. */
    it.each<[string, WorkspaceData]>([
        ['bruno', BRUNO_SAMPLE],
        ['every part of a Request', FULL_SYNC_WORKSPACE],
        ['the official schemas', OFFICIAL_SAMPLE],
        ['insomnia', INSOMNIA_SAMPLE],
        ['mandor Request', SYNC_WORKSPACE],
        ['postman', POSTMAN_SAMPLE],
    ])('validates the sample of %s', async (_name, sample) => {
        const text = documentYamlOf(irToDocument(workspaceToIr(sample)));

        await expect(parseOpenapiDocument(text)).resolves.toBeTruthy();
    });

    it('validates responses without a status, with a range and with a text for one', async () => {
        const answer = { contentType: 'application/json', body: '{}' };
        const examples = ['', '', '2xx', 'OK', '99', 'default', '200'].map((status) => ({
            ...answer,
            name: status,
            status,
        }));
        const document = irToDocument({
            ...heldDocumentOf(),
            operations: heldDocumentOf().operations.map((operation) =>
                operation.http === undefined
                    ? operation
                    : { ...operation, http: { ...operation.http, responses: examples } },
            ),
        });

        await expect(parseOpenapiDocument(documentYamlOf(document))).resolves.toBeTruthy();
    });
});
