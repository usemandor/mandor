import type { InteropOperation } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { documentToInterop } from '../../../src/openapi/import/document-to-interop.js';
import { folderTagOf, tagFoldersOf } from '../../../src/openapi/import/tag-folders.js';

const DOCUMENT = `
openapi: 3.1.0
info: { title: t, version: '1' }
tags:
  - { name: A, description: top }
  - { name: Nobody }
paths:
  /one:
    get: { tags: ['A / B'], responses: { '200': { description: ok } } }
  /two:
    get: { tags: [' / '], responses: { '200': { description: ok } } }
`;

describe('the folders the tags of a document open', () => {
    it('nest by the path of the tag, each with its doc', async () => {
        const ir = await documentToInterop(DOCUMENT);
        const folders = tagFoldersOf(ir, 'c', new Map());

        expect([...folders].map(([path, folder]) => [path, folder.route, folder.fields])).toEqual([
            ['A', 'c/a', { name: 'A', description: 'top' }],
            ['A / B', 'c/a/b', { name: 'B' }],
        ]);
    });

    it('are none for an operation with no tag to name one', () => {
        const bare = { http: { tags: [' / '] } } as Partial<InteropOperation>;

        expect(folderTagOf(bare as InteropOperation)).toBe('');
    });
});
