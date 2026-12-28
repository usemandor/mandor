import { randomBytes } from 'node:crypto';
import { appendFile, mkdtemp, rename, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SendBody, StreamedBody } from '@mandor/transport-sync';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { fileBody } from '../../src/request/file-body.js';
import { RepoFileError } from '../../src/request/repo-file-error.js';
import { requestBodyBytes } from '../../src/request/request-body-bytes.js';
import { concatOf, streamedOf } from './support/streamed.js';

/** Over the size a body is held up to, and not a whole number of the pieces it is read in. */
const BIG = 2 * 1024 * 1024 + 123;

const CONTENT = randomBytes(BIG);

let root: string;
let path: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-file-body-'));
    path = join(root, 'big.bin');
    await writeFile(path, CONTENT);
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

/** Reads the whole body, doing `meanwhile` once the first piece came out. */
async function readWhile(body: StreamedBody, meanwhile: () => Promise<unknown>): Promise<number> {
    let read = 0;

    for await (const piece of body.chunks()) {
        if (read === 0) {
            await meanwhile();
        }

        read += piece.byteLength;
    }

    return read;
}

describe('the body a file makes', () => {
    it('holds a small one', async () => {
        await writeFile(join(root, 'small.txt'), 'green');

        const body = await fileBody(join(root, 'small.txt'), 'small.txt');

        expect(body).toEqual(Buffer.from('green'));
    });

    it('reads a big one a piece at a time, and again from the start', async () => {
        const body = streamedOf(await fileBody(path, 'big.bin'));
        const sizes: number[] = [];

        for await (const piece of body.chunks()) {
            sizes.push(piece.byteLength);
        }

        expect(body.byteLength).toBe(BIG);
        expect(Math.max(...sizes)).toBe(256 * 1024);
        expect((await concatOf(body)).equals(CONTENT)).toBe(true);
        expect((await concatOf(body)).equals(CONTENT)).toBe(true);
    });

    it('fails by name, before the last piece, when the file grows while it goes', async () => {
        const body = streamedOf(await fileBody(path, 'big.bin'));

        const read = readWhile(body, () => appendFile(path, 'more'));

        await expect(read).rejects.toThrow(
            new RepoFileError('the file of the body changed while it was sent: big.bin'),
        );
    });

    it('fails when the file is written over with as many bytes', async () => {
        const body = streamedOf(await fileBody(path, 'big.bin'));
        const later = new Date(Date.now() + 60_000);

        const read = readWhile(body, async () => {
            await writeFile(path, randomBytes(BIG));
            await utimes(path, later, later);
        });

        await expect(read).rejects.toThrow('changed while it was sent: big.bin');
    });

    it('fails when the file is taken away while it goes', async () => {
        const body = streamedOf(await fileBody(path, 'big.bin'));

        const read = readWhile(body, () => rm(path));

        await expect(read).rejects.toThrow('was removed while it was sent: big.bin');
    });

    it('fails by name when the file is gone before its first piece', async () => {
        const body = streamedOf(await fileBody(path, 'big.bin'));

        await rm(path);

        await expect(concatOf(body)).rejects.toThrow('was removed while it was sent: big.bin');
    });

    it('never reads another file put where the one checked was', async () => {
        const body = streamedOf(await fileBody(path, 'big.bin'));

        await writeFile(join(root, 'other.bin'), randomBytes(BIG));
        await rename(join(root, 'other.bin'), path);

        await expect(concatOf(body)).rejects.toThrow('changed while it was sent: big.bin');
    });
});

const PLACE = { workspaceId: 'w1', itemPath: 'shop/upload' };

async function formOf(boundary?: string): Promise<SendBody | undefined> {
    const fields = [
        { key: 'name', value: 'tea', kind: 'text' as const },
        { key: 'photo', value: 'big.bin', kind: 'file' as const },
    ];
    const type = `multipart/form-data; boundary=${boundary ?? 'fixed'}`;
    const sent = await requestBodyBytes({ root, ...PLACE }, { type: 'form', fields }, [
        ['Content-Type', type],
    ]);

    return sent.bytes;
}

describe('a form with a big file', () => {
    it('is streamed, its head and its file in the order of the rows', async () => {
        const body = streamedOf(await formOf());
        const sent = await concatOf(body);
        const at = sent.indexOf(CONTENT);

        expect(body.byteLength).toBe(sent.length);
        expect(sent.subarray(0, at).toString()).toContain('name="photo"; filename="big.bin"');
        expect(sent.subarray(at + BIG).toString()).toBe('\r\n--fixed--\r\n');
    });

    it('says what was typed, without the file', async () => {
        const body = streamedOf(await formOf());
        const outline = Buffer.from(body.outline ?? []).toString();

        expect(outline).toContain('name="name"\r\n\r\ntea');
        expect(outline).toContain('filename="big.bin"');
        expect(outline.length).toBeLessThan(400);
    });

    it('gives up a written boundary the file holds, across two pieces too', async () => {
        const content = Buffer.from(CONTENT);

        content.write('--fixed', 256 * 1024 - 3);
        await writeFile(path, content);

        const body = streamedOf(await formOf());

        expect((await concatOf(body)).subarray(-64).toString()).not.toContain('--fixed--');
    });
});
