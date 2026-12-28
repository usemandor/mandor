import { describe, expect, it } from 'vitest';

import { documentsOf as brunoDocumentsOf } from '../src/bruno/export/documents-of.js';
import { requestResourceOf } from '../src/bruno/import/request-resource.js';
import { documentsOf as postmanDocumentsOf } from '../src/postman/export/documents-of.js';
import { requestOf } from './postman/support/sample-workspace.js';
import { requestNode, rowOf } from './bruno/support/trees.js';

const WRITTEN = '{{$uuid}}/{{$isoTimestamp}}/{{$timestamp}}';
const THEIRS = '{{$guid}}/{{$isoTimestamp}}/{{$timestamp}}';

function workspace() {
    const request = requestOf('ids', {
        headers: [{ key: 'X-Id', value: WRITTEN, enabled: true }],
        scripts: { onBeforeRequest: { source: "'{{$uuid}}'" } },
    });

    return {
        name: 'T',
        connections: [],
        environments: [],
        globals: [],
        docs: [],
        collections: [
            {
                name: 'c',
                folders: [],
                items: [request],
                settings: { variables: [], headers: [] },
            },
        ],
    };
}

describe('the dynamic variables of Postman and Bruno', () => {
    it.each([
        ['Postman', postmanDocumentsOf],
        ['Bruno', brunoDocumentsOf],
    ])('writes a UUID to %s as it names one, and leaves the scripts', (_name, documentsOf) => {
        const written = JSON.stringify(documentsOf(workspace()));

        expect(written).toContain(THEIRS);
        expect(written).toContain("'{{$uuid}}'");
    });

    it('reads them from Bruno under the names of Mandor, and says which it has not', () => {
        const node = requestNode({ headers: [rowOf('X-Id', `${THEIRS}{{$randomColor}}`)] });
        const resource = requestResourceOf(node, 'c', 'c/r');

        expect(resource.fields['headers']).toMatchObject([{ value: `${WRITTEN}{{$randomColor}}` }]);
        expect(resource.degradations).toEqual([
            { code: 'dynamicVariableUnsupported', values: { name: '$randomColor' } },
        ]);
    });
});
