import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { listDocuments, textFault } from '@mandor/interop-core';
import { brunoFormat, openapiFormat, postmanFormat } from '@mandor/interop-formats';
import { listPicked } from '@mandor/store-fs';

const COLLECTION =
    '{"info":{"name":"Tienda","schema":"https://schema.getpostman.com/json/collection/v2.1.0/collection.json"},"item":[]}';

const MIXED: readonly (readonly [string, string])[] = [
    ['uno.postman_collection.json', COLLECTION],
    ['dos.postman_collection.json', COLLECTION],
    ['api.yaml', 'openapi: 3.0.3\ninfo:\n    title: Api\n    version: "1"\npaths: {}\n'],
    ['tienda/opencollection.yml', 'opencollection: 1.0.0\ninfo:\n    name: Tienda\n'],
    ['tienda/alta.yml', 'info:\n    name: alta\n    type: http\n'],
    ['tienda/dentro/bruno.json', '{"version":"1","name":"Dentro","type":"collection"}'],
    ['tienda/dentro/baja.bru', 'meta {\n  name: baja\n}\n'],
    ['package.json', '{"name":"web","private":true}'],
    ['logo.png', '\u0089PNG'],
    ['cortado.json', '{\n    "info": {\n        "name": "Cortado",\n'],
];

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-mixed-'));

    for (const [path, text] of MIXED) {
        const file = join(dir, 'mezcla', ...path.split('/'));

        await mkdir(join(file, '..'), { recursive: true });
        await writeFile(file, text, 'utf8');
    }
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

describe('a mixed folder', () => {
    it('is told apart into its documents without opening any', async () => {
        const listed = await listPicked([join(dir, 'mezcla')], new AbortController().signal);

        const documents = listDocuments(listed, [postmanFormat, openapiFormat, brunoFormat]);

        expect(documents.map(({ name, files }) => [name, files.length])).toEqual([
            ['api.yaml', 1],
            ['cortado.json', 1],
            ['dos.postman_collection.json', 1],
            ['package.json', 1],
            ['tienda', 2],
            ['dentro', 2],
            ['uno.postman_collection.json', 1],
        ]);
    });

    it('says where its broken document stops', async () => {
        const text = await readFile(join(dir, 'mezcla', 'cortado.json'), 'utf8');

        expect(textFault(text)).toEqual({ syntax: 'json', cut: true, line: 3 });
    });
});
