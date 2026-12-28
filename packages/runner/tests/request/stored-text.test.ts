import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { bodyFile } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { READ_BACK_BYTES, storedText } from '../../src/request/stored-text.js';

const REF = 'a'.repeat(64);

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-stored-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function filed(bytes: Uint8Array): Promise<void> {
    const file = bodyFile(root, REF);

    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes);
}

function stored(bytes: number, contentType = 'application/json') {
    return { kind: 'stored' as const, ref: REF, bytes, contentType };
}

describe('the text of a body that went to disk', () => {
    it('is read in the charset its type declares', async () => {
        await filed(Buffer.from('año', 'latin1'));

        expect(await storedText(root, stored(3, 'text/plain; charset=iso-8859-1'))).toEqual({
            text: 'año',
        });
    });

    it('says why there is none: not text, gone, or too large to read back', async () => {
        expect(await storedText(root, stored(3))).toEqual({ unread: 'gone' });

        await filed(Buffer.from('año', 'latin1'));

        expect(await storedText(root, stored(3))).toEqual({ unread: 'not-text' });
        expect(await storedText(root, stored(READ_BACK_BYTES + 1))).toEqual({
            unread: 'too-large',
        });
    });
});
