import { mkdir, mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { IMPORT_FILE_BYTES } from '@mandor/interop-core';
import { PickTooLargeError } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { arrivingDocuments } from '../../src/import/arriving-documents.js';
import { fixtureFormat } from '../interop/fixture-format.js';

const NEVER = new AbortController().signal;

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-arriving-'));
});

afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
});

function arriving(paths: string[], texts: Parameters<typeof arrivingDocuments>[0]['texts'] = []) {
    return arrivingDocuments({ paths, texts }, [fixtureFormat], NEVER);
}

async function sparse(name: string, bytes: number): Promise<string> {
    const path = join(dir, name);

    await writeFile(path, '');
    await truncate(path, bytes);

    return path;
}

describe('the documents of what arrived', () => {
    it('gives one per file a format reads in a folder, without opening any', async () => {
        await mkdir(join(dir, 'api'));
        await writeFile(join(dir, 'api', 'a.json'), 'aaaa', 'utf8');
        await writeFile(join(dir, 'api', 'notes.txt'), 'x', 'utf8');

        await expect(arriving([join(dir, 'api')])).resolves.toMatchObject([
            { file: 'a.json', chosen: false, bytes: 4 },
        ]);
    });

    it('takes a dropped text as chosen, and weighs it', async () => {
        const texts = [{ path: '/elsewhere' }, { name: 'b.json', text: 'ñ' }];

        await expect(arriving([], texts)).resolves.toEqual([
            { file: 'b.json', chosen: true, source: { name: 'b.json', text: 'ñ' }, bytes: 2 },
        ]);
    });

    it('refuses alone the document past what one file may weigh', async () => {
        const large = await sparse('large.json', IMPORT_FILE_BYTES + 1);
        const [first, second] = await arriving([large], [{ name: 'huge.har', megabytes: 300 }]);

        expect(first?.problem).toEqual({ code: 'too-big', megabytes: 257 });
        expect(second?.problem).toEqual({ code: 'too-big', megabytes: 300 });
    });

    it('refuses the whole of what weighs more than one import reads', async () => {
        const paths = await Promise.all(
            [1, 2, 3, 4, 5].map((index) => sparse(`${String(index)}.json`, IMPORT_FILE_BYTES)),
        );

        await expect(arriving(paths)).rejects.toBeInstanceOf(PickTooLargeError);
    });
});
