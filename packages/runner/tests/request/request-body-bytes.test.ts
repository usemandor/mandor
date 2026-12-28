import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GRAPHQL_RESPONSE_ACCEPT } from '@mandor/schema';

import type { SendBody } from '@mandor/transport-sync';
import { requestBodyBytes } from '../../src/request/request-body-bytes.js';
import type { ResolvedBody } from '../../src/request/request-templates.js';
import { heldOf } from './support/streamed.js';

const ASKING = { workspaceId: 'w1', itemPath: 'shop/upload' };

/** Holds the repo and what sits beside it, outside of it. */
let base: string;
let root: string;

beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'mandor-body-bytes-'));
    root = join(base, 'repo');
    await mkdir(join(root, 'files'), { recursive: true });
    await writeFile(join(root, 'files', 'logo.png'), Buffer.from([137, 80, 78, 71]));
});

afterEach(async () => {
    await rm(base, { recursive: true, maxRetries: 10, force: true });
});

function send(body: ResolvedBody, headers: [string, string][] = []) {
    return requestBodyBytes({ root, ...ASKING }, body, headers);
}

function text(bytes: SendBody | undefined): string {
    return new TextDecoder().decode(bytes && heldOf(bytes));
}

describe('the bytes and the content type of a request body', () => {
    it('sends no bytes and adds no header when there is no body', async () => {
        expect(await send({ type: 'none' })).toEqual({ bytes: undefined, headers: [] });
    });

    it.each([
        ['json', 'application/json'],
        ['xml', 'application/xml'],
        ['text', 'text/plain; charset=utf-8'],
    ] as const)('sends a %s body as utf-8 with the type it implies', async (type, contentType) => {
        const sent = await send({ type, content: '{"é":1}' });

        expect(text(sent.bytes)).toBe('{"é":1}');
        expect(sent.headers).toEqual([['content-type', contentType]]);
    });

    /** The GraphQL over HTTP draft: a GraphQL body asks back its own type before plain JSON. */
    it('sends a GraphQL body as its JSON payload, asking back the GraphQL response type', async () => {
        const sent = await send({ type: 'graphql', query: '{ a }', variables: '' });

        expect(text(sent.bytes)).toBe('{"query":"{ a }"}');
        expect(sent.headers).toEqual([
            ['content-type', 'application/json'],
            ['accept', GRAPHQL_RESPONSE_ACCEPT],
        ]);
    });

    it('lets the Accept the user wrote win, whatever its case', async () => {
        const sent = await send({ type: 'graphql', query: '{ a }', variables: '' }, [
            ['ACCEPT', 'application/json'],
        ]);

        expect(sent.headers).toEqual([
            ['ACCEPT', 'application/json'],
            ['content-type', 'application/json'],
        ]);
    });

    it('lets the content type the user wrote win, whatever its case', async () => {
        const sent = await send({ type: 'json', content: '{}' }, [
            ['Content-Type', 'application/vnd.api+json'],
        ]);

        expect(sent.headers).toEqual([['Content-Type', 'application/vnd.api+json']]);
    });

    it('encodes urlencoded fields, spaces and reserved characters included', async () => {
        const sent = await send({
            type: 'urlencoded',
            fields: [
                ['a b', 'c&d'],
                ['e', ''],
            ],
        });

        expect(text(sent.bytes)).toBe('a+b=c%26d&e=');
        expect(sent.headers).toEqual([['content-type', 'application/x-www-form-urlencoded']]);
    });

    it('sends the file of the repo a binary body names, with no type of its own', async () => {
        const sent = await send({ type: 'binary', file: 'files/logo.png' });

        expect([...heldOf(sent.bytes)]).toEqual([137, 80, 78, 71]);
        expect(sent.headers).toEqual([]);
    });

    it('builds a multipart body with the boundary in its content type', async () => {
        const sent = await send({
            type: 'form',
            fields: [
                { key: 'name', value: 'Ana', kind: 'text' },
                { key: 'logo', value: 'files/logo.png', kind: 'file' },
            ],
        });
        const contentType = sent.headers.find(([name]) => name === 'content-type')?.[1] ?? '';

        expect(contentType).toMatch(/^multipart\/form-data; boundary=/);
        expect(text(sent.bytes)).toContain('name="logo"; filename="logo.png"');
        expect(text(sent.bytes)).toContain('Ana');
    });

    it.each([
        ['files/logo.png', 'image/png'],
        ['files/PHOTO.JPG', 'image/jpeg'],
        ['files/a.pdf', 'application/pdf'],
        ['files/a.json', 'application/json'],
        ['files/a.weird', 'application/octet-stream'],
        ['files/constructor', 'application/octet-stream'],
    ])('sends the file %s of a form as %s', async (file, type) => {
        await writeFile(join(root, ...file.split('/')), 'x');

        const sent = await send({
            type: 'form',
            fields: [{ key: 'f', value: file, kind: 'file' }],
        });

        expect(text(sent.bytes)).toContain(`Content-Type: ${type}\r\n\r\nx`);
    });

    it('sends the text of a form field byte for byte, line breaks included', async () => {
        const sent = await send({
            type: 'form',
            fields: [{ key: 'note', value: 'one\ntwo\rthree\r\nfour', kind: 'text' }],
        });
        const boundary = sent.headers[0]?.[1].split('boundary=')[1] ?? '';

        expect(text(sent.bytes)).toContain(
            `name="note"\r\n\r\none\ntwo\rthree\r\nfour\r\n--${boundary}--`,
        );
    });

    it('escapes the quotes and line breaks of the names of a form', async () => {
        await writeFile(join(root, 'files', 'a b.txt'), 'x');

        const sent = await send({
            type: 'form',
            fields: [{ key: 'a"b\nc', value: 'files/a b.txt', kind: 'file' }],
        });

        expect(text(sent.bytes)).toContain('name="a%22b%0D%0Ac"; filename="a b.txt"');
    });

    it('writes a form the server reads back field by field', async () => {
        const sent = await send({
            type: 'form',
            fields: [
                { key: 'name', value: 'Añá', kind: 'text' },
                { key: 'logo', value: 'files/logo.png', kind: 'file' },
            ],
        });
        const read = await new Response(new Uint8Array(heldOf(sent.bytes)), {
            headers: sent.headers.map(([name, value]): [string, string] => [name, value]),
        }).formData();
        const logo = read.get('logo') as File;

        expect(read.get('name')).toBe('Añá');
        expect([logo.name, logo.type]).toEqual(['logo.png', 'image/png']);
        expect([...new Uint8Array(await logo.arrayBuffer())]).toEqual([137, 80, 78, 71]);
    });

    /** Nothing is sent empty in silence: the send says which field has no file. */
    it('refuses a file field with no file, by its name', async () => {
        const fields = [
            { key: 'name', value: 'Ana', kind: 'text' as const },
            { key: 'logo', value: '', kind: 'file' as const },
        ];

        await expect(send({ type: 'form', fields })).rejects.toThrow(
            'no file is chosen for the field "logo"',
        );
        await expect(send({ type: 'binary', file: '' })).rejects.toThrow(
            'no file is chosen for the body',
        );
    });

    it('fails when the file a form names does not exist', async () => {
        await expect(
            send({ type: 'form', fields: [{ key: 'f', value: 'files/none', kind: 'file' }] }),
        ).rejects.toThrow();
    });

    it('fails when a file of the form is outside the repo', async () => {
        await writeFile(join(base, 'x'), 'not of the repo', 'utf8');

        await expect(
            send({ type: 'form', fields: [{ key: 'f', value: '../x', kind: 'file' }] }),
        ).rejects.toThrow('outside what a request may send');
    });
});

/** The type that travels and the boundary the body was written with. */
async function formSent(written: string, value = '1') {
    const sent = await send({ type: 'form', fields: [{ kind: 'text', key: 'a', value }] }, [
        ['Content-Type', written],
    ]);
    const body = text(sent.bytes);

    return {
        headers: sent.headers,
        boundary: body.slice(2, body.indexOf('\r\n')),
        body,
    };
}

describe('a form under a multipart type written by hand', () => {
    it('completes the boundary the written type lacks, and keeps the rest', async () => {
        const { headers, boundary } = await formSent('multipart/form-data; charset=utf-8;');

        expect(boundary).toMatch(/^----MandorFormBoundary/);
        expect(headers).toEqual([
            ['Content-Type', `multipart/form-data; charset=utf-8; boundary=${boundary}`],
        ]);
    });

    it.each([
        ['bare', 'multipart/form-data; boundary=mio', 'mio'],
        ['quoted', 'multipart/mixed; Boundary="a b:c"; charset=utf-8', 'a b:c'],
    ])('writes the body with the boundary it brings, %s', async (_how, written, expected) => {
        const { headers, boundary } = await formSent(written);

        expect(boundary).toBe(expected);
        expect(headers).toEqual([['Content-Type', written]]);
    });

    it.each([
        ['longer than RFC 2046 allows', `multipart/form-data; boundary=${'x'.repeat(71)}`, '1'],
        ['made of characters it forbids', 'multipart/form-data; boundary="a{b}"', '1'],
        ['found inside the body', 'multipart/form-data; boundary=mio', 'x\r\n--mio--\r\ny'],
    ])('swaps a boundary %s for one that holds', async (_why, written, value) => {
        const { headers, boundary } = await formSent(written, value);

        expect(boundary).toMatch(/^----MandorFormBoundary/);
        expect(headers).toEqual([['Content-Type', `multipart/form-data; boundary=${boundary}`]]);
    });

    it('completes only the type, and sends the other lines as written', async () => {
        const sent = await send(
            { type: 'form', fields: [{ kind: 'text', key: 'a', value: '1' }] },
            [
                ['X-Trace', 'abc'],
                ['Content-Type', 'multipart/form-data'],
            ],
        );

        expect(sent.headers).toEqual([
            ['X-Trace', 'abc'],
            ['Content-Type', expect.stringMatching(/^multipart\/form-data; boundary=/)],
        ]);
    });

    it('leaves a type that is no multipart as it was written', async () => {
        const { headers } = await formSent('application/octet-stream');

        expect(headers).toEqual([['Content-Type', 'application/octet-stream']]);
    });
});
