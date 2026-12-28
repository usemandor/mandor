import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { bodyFile } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { judgedAnswer } from '../../src/request/judged-body.js';
import { answered } from './support/contract-fixture.js';

const REF = 'b'.repeat(64);

const STORED = {
    kind: 'stored' as const,
    ref: REF,
    bytes: 8,
    contentType: 'application/json',
};

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-judged-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('the body of an answer that went to disk', () => {
    it('is read back and judged as any other', async () => {
        await mkdir(dirname(bodyFile(root, REF)), { recursive: true });
        await writeFile(bodyFile(root, REF), '{"id":1}');

        expect(await judgedAnswer(answered(null, { body: STORED }), root)).toEqual({
            value: { id: 1 },
        });
    });

    it('says why it was not judged when no file or no folder answers for it', async () => {
        const gone = { unchecked: 'The body went to disk and its file cannot be read.' };

        expect(await judgedAnswer(answered(null, { body: STORED }), root)).toEqual(gone);
        expect(await judgedAnswer(answered(null, { body: STORED }), undefined)).toEqual(gone);
    });

    it('says it is not text when the bytes on disk are none', async () => {
        await mkdir(dirname(bodyFile(root, REF)), { recursive: true });
        await writeFile(bodyFile(root, REF), Buffer.from([0xff, 0xfe, 0x00, 0x80]));

        expect(await judgedAnswer(answered(null, { body: STORED }), root)).toEqual({
            unchecked: 'The body is not text.',
        });
    });
});
