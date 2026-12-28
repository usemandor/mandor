import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { requestBodyBytes } from '../../src/request/request-body-bytes.js';
import type { ResolvedBody } from '../../src/request/request-templates.js';
import { heldOf } from './support/streamed.js';

type Fields = Extract<ResolvedBody, { type: 'form' }>['fields'];

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-part-type-'));
    await mkdir(join(root, 'files'));
    await writeFile(join(root, 'files', 'logo.png'), Buffer.from([137, 80, 78, 71]));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

/** The head of each part, in order, as it went out. */
async function headsOf(fields: Fields): Promise<string[]> {
    const { bytes } = await requestBodyBytes(
        { itemPath: null, root, workspaceId: 'w1' },
        { type: 'form', fields },
        [],
    );
    const parts = new TextDecoder().decode(heldOf(bytes)).split(/--[^\r\n]+\r\n/u);

    return parts.slice(1, fields.length + 1).map((part) => part.split('\r\n\r\n')[0] ?? '');
}

describe('the content type a form field names', () => {
    it('goes as the header of its part, on a text and on a file over its extension', async () => {
        const heads = await headsOf([
            { key: 'data', value: '{}', kind: 'text', contentType: 'application/json' },
            { key: 'logo', value: 'files/logo.png', kind: 'file', contentType: 'a/b; q="x"' },
        ]);

        expect(heads).toEqual([
            'Content-Disposition: form-data; name="data"\r\nContent-Type: application/json',
            'Content-Disposition: form-data; name="logo"; filename="logo.png"\r\nContent-Type: a/b; q="x"',
        ]);
    });

    it('is Auto when empty: no header on a text, the type of the extension on a file', async () => {
        const heads = await headsOf([
            { key: 'data', value: '{}', kind: 'text', contentType: '' },
            { key: 'logo', value: 'files/logo.png', kind: 'file', contentType: '  ' },
        ]);

        expect(heads).toEqual([
            'Content-Disposition: form-data; name="data"',
            'Content-Disposition: form-data; name="logo"; filename="logo.png"\r\nContent-Type: image/png',
        ]);
    });

    /** A variable may hold anything: a line break would open a header nobody wrote. */
    it('never breaks the head of its part into more headers', async () => {
        const heads = await headsOf([
            { key: 'a', value: '1', kind: 'text', contentType: 'a/b\r\nX-Evil: 1' },
        ]);

        expect(heads).toEqual([
            'Content-Disposition: form-data; name="a"\r\nContent-Type: a/b%0D%0AX-Evil: 1',
        ]);
    });
});
