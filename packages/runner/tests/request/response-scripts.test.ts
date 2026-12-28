import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runLimitsOf, SCRIPT_LIMITS } from '@mandor/script';
import { bodiesDir, bodyFile } from '@mandor/store-fs';

import { responseBody } from '../../src/request/response-scripts.js';

const REF = 'a'.repeat(64);

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-response-text-'));
    await mkdir(bodiesDir(root), { recursive: true });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function stored(bytes: number) {
    return { kind: 'stored' as const, ref: REF, bytes, contentType: 'text/plain' };
}

const MAX = SCRIPT_LIMITS.payloadBytes;

describe('responseBody', () => {
    it('reads an empty answer as empty text and a body of text as it came', async () => {
        expect(await responseBody(root, null, MAX)).toEqual({ text: '' });
        expect(
            await responseBody(root, { kind: 'inline', encoding: 'utf8', text: 'hi' }, MAX),
        ).toEqual({ text: 'hi' });
    });

    it('gives nothing of a body that is not text', async () => {
        const binary = { kind: 'inline' as const, encoding: 'base64' as const, data: '//4AgA==' };

        expect(await responseBody(root, binary, MAX)).toEqual({});
    });

    it('says which size a body over the one a script may read went past', async () => {
        const big = 'x'.repeat(MAX + 1);

        expect(
            await responseBody(root, { kind: 'inline', encoding: 'utf8', text: big }, MAX),
        ).toEqual({ overBytes: MAX });
        expect(await responseBody(root, stored(MAX + 1), MAX)).toEqual({ overBytes: MAX });
    });

    it('gives whole a body under a size the person raised', async () => {
        const big = 'x'.repeat(MAX + 1);
        const raised = runLimitsOf({ maxSeconds: 5, maxBodyMb: 5 }).payloadBytes;

        expect(
            await responseBody(root, { kind: 'inline', encoding: 'utf8', text: big }, raised),
        ).toEqual({ text: big });
    });

    it('reads a stored body from its file while the send holds it', async () => {
        await writeFile(bodyFile(root, REF), 'from disk');

        expect(await responseBody(root, stored(9), MAX)).toEqual({ text: 'from disk' });
    });

    it('gives nothing of a stored body that cannot be read or is not text', async () => {
        expect(await responseBody(root, stored(9), MAX)).toEqual({});

        await writeFile(bodyFile(root, REF), Buffer.from([0xff, 0xfe, 0x00, 0x80]));

        expect(await responseBody(root, stored(4), MAX)).toEqual({});
        expect(await responseBody(root, { ...stored(4), ref: '../x' }, MAX)).toEqual({});
    });

    it('reads a body in the charset its type declares, as the screen does', async () => {
        const data = Buffer.from('año é', 'latin1').toString('base64');
        const latin = { kind: 'inline' as const, encoding: 'base64' as const, data };
        const declared = 'text/plain; charset=iso-8859-1';

        expect(await responseBody(root, latin, MAX, declared)).toEqual({ text: 'año é' });

        await writeFile(bodyFile(root, REF), Buffer.from('año é', 'latin1'));

        expect(await responseBody(root, stored(5), MAX, declared)).toEqual({ text: 'año é' });
        expect(await responseBody(root, stored(5), MAX, 'text/plain')).toEqual({});
        expect(await responseBody(root, stored(5), MAX, 'text/plain; charset=nobody')).toEqual({});
    });
});
