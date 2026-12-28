import { mkdir, mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { MIB_BYTES } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    arrivingDocuments,
    type Arrival,
    type ArrivingDocument,
} from '../../src/import/arriving-documents.js';
import { limitsInForce, setLimitsInForce } from '../../src/limits/limits-in-force.js';
import { fixtureFormat } from '../interop/fixture-format.js';

const NEVER = new AbortController().signal;

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-arriving-'));
});

afterEach(async () => {
    setLimitsInForce(null);
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

async function arriving(
    paths: string[],
    texts: Arrival['texts'] = [],
): Promise<ArrivingDocument[]> {
    const arrived = await arrivingDocuments({ paths, texts }, [fixtureFormat], NEVER);

    if ('over' in arrived) {
        throw new Error('it should not weigh too much');
    }

    return arrived.documents;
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

    it('refuses alone the document past what one file may weigh, and says how much', async () => {
        const problem = { code: 'too-big', limit: 256 * MIB_BYTES };
        const small = await sparse('small.json', problem.limit);
        const large = await sparse('large.json', problem.limit + 1);
        const documents = await arriving([large, small], [{ name: 'huge.har', megabytes: 501 }]);

        expect(documents.map((document) => document.problem)).toEqual([
            problem,
            undefined,
            problem,
        ]);
    });

    it('holds each file to the weight chosen in the settings, and keeps no text past it', async () => {
        const large = await sparse('large.json', 2 * MIB_BYTES);
        const text = 'x'.repeat(2 * MIB_BYTES);

        setLimitsInForce({ ...limitsInForce(), importFileMb: 1 });

        await expect(arriving([large], [{ name: 'b.json', text }])).resolves.toMatchObject([
            { file: 'large.json', problem: { code: 'too-big', limit: MIB_BYTES } },
            {
                file: 'b.json',
                source: { name: 'b.json', text: '' },
                bytes: 2 * MIB_BYTES,
                problem: { code: 'too-big', limit: MIB_BYTES },
            },
        ]);

        setLimitsInForce({ ...limitsInForce(), importFileMb: 2 });

        await expect(arriving([large], [{ name: 'b.json', text }])).resolves.toEqual([
            expect.not.objectContaining({ problem: expect.anything() as unknown }),
            { file: 'b.json', chosen: true, source: { name: 'b.json', text }, bytes: text.length },
        ]);
    });

    it('refuses the whole of what weighs more than comes at once, and says how much', async () => {
        const paths = await Promise.all(
            [1, 2, 3, 4, 5].map((index) => sparse(`${String(index)}.json`, 256 * MIB_BYTES)),
        );
        const refused = await arrivingDocuments({ paths, texts: [] }, [fixtureFormat], NEVER);

        setLimitsInForce({ ...limitsInForce(), importBatchMb: 2048 });

        expect(refused).toEqual({ over: 1024 * MIB_BYTES });
        await expect(arriving(paths)).resolves.toHaveLength(5);
    });
});
