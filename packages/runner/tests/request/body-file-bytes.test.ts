import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { grantLocalFile } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { bodyFileBytes } from '../../src/request/body-file-bytes.js';
import { requestBodyBytes } from '../../src/request/request-body-bytes.js';
import type { ResolvedBodyOf } from '../../src/request/request-templates.js';
import { heldOf } from './support/streamed.js';

const ASKING = { workspaceId: 'w1', itemPath: 'shop/upload' };

/** Holds the repo and the files of the machine beside it. */
let base: string;
let root: string;

beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'mandor-body-files-'));
    root = join(base, 'repo');
    await mkdir(join(root, '.mandor'), { recursive: true });
    await mkdir(join(root, 'files'));
    await writeFile(join(base, 'tea.txt'), 'green', 'utf8');
    await writeFile(join(base, 'milk.txt'), 'white', 'utf8');
    await writeFile(join(root, 'files', 'old.txt'), 'kept', 'utf8');
    await writeFile(join(root, '.mandor', 'secrets.json'), 'token', 'utf8');
    await grantLocalFile(root, { ...ASKING, id: 'f1', path: join(base, 'tea.txt') });
});

afterEach(async () => {
    await rm(base, { recursive: true, maxRetries: 10, force: true });
});

const CHOSEN = { path: '', local: { id: 'f1' }, field: 'doc' };

function read(file: Parameters<typeof bodyFileBytes>[1], place = {}) {
    return bodyFileBytes({ root, ...ASKING, ...place }, file);
}

async function textOf(file: Parameters<typeof bodyFileBytes>[1], place = {}): Promise<string> {
    const { bytes } = await read(file, place);

    return new TextDecoder().decode(heldOf(bytes));
}

describe('the file of a field on this machine', () => {
    it('reads the one chosen here for this request, under its own name', async () => {
        expect((await read(CHOSEN)).filename).toBe('tea.txt');
        expect(await textOf(CHOSEN)).toBe('green');
    });

    it('asks for one when nothing was chosen for this request here', async () => {
        await expect(read(CHOSEN, { itemPath: 'shop/other' })).rejects.toThrow(
            'no file is chosen for the field "doc"',
        );
        await expect(read({ path: '', local: undefined })).rejects.toThrow(
            'no file is chosen for the body',
        );
    });

    it('says which one is gone, by its name', async () => {
        await rm(join(base, 'tea.txt'));

        await expect(read(CHOSEN)).rejects.toThrow(
            'the file chosen for the field "doc" is no longer where it was: tea.txt',
        );
    });

    it('ends what it asks with what the caller advises', async () => {
        const advice = 'Ask the person to choose it in the app';

        await expect(read({ path: '', local: undefined }, { advice })).rejects.toThrow(
            'no file is chosen for the body. Ask the person to choose it in the app',
        );
    });

    it('never reads the folders of the app, even chosen', async () => {
        const path = join(root, '.mandor', 'secrets.json');

        await grantLocalFile(root, { ...ASKING, id: 'f2', path });

        await expect(read({ path: '', local: { id: 'f2' }, field: 'doc' })).rejects.toThrow(
            'the file of the field "doc" is outside what a request may send: secrets.json',
        );
    });
});

describe('the path an older workspace wrote', () => {
    const WRITTEN = { path: 'files/old.txt', local: undefined, field: 'doc' };

    it('is still sent when the file is there', async () => {
        expect((await read(WRITTEN)).filename).toBe('old.txt');
        expect(await textOf(WRITTEN)).toBe('kept');
    });

    it('gives way to a file chosen here', async () => {
        expect(await textOf({ ...WRITTEN, local: { id: 'f1' } })).toBe('green');
    });

    it('says which field it was when the file is not there', async () => {
        await expect(read({ ...WRITTEN, path: 'files/none.txt' })).rejects.toThrow(
            'the file of the field "doc" cannot be read: none.txt',
        );
    });
});

describe('a file the person handed to the run', () => {
    it('is read instead of the one chosen in the app', async () => {
        expect(await textOf({ ...CHOSEN, given: join(base, 'milk.txt') })).toBe('white');
    });

    it('says which one cannot be read', async () => {
        await expect(read({ ...CHOSEN, given: join(base, 'none.txt') })).rejects.toThrow(
            'the file handed to the field "doc" cannot be read: none.txt',
        );
    });
});

type FormField = ResolvedBodyOf<'form'>['fields'][number];

function fileField(key: string, more: Partial<FormField> = {}): FormField {
    return { key, value: '', kind: 'file', ...more };
}

async function formSent(fields: FormField[], given?: ReadonlyMap<string, readonly string[]>) {
    const place = { root, ...ASKING, ...(given && { given: { fields: given } }) };
    const { bytes } = await requestBodyBytes(place, { type: 'form', fields }, []);

    return new TextDecoder().decode(heldOf(bytes));
}

describe('a body with files', () => {
    it('sends the chosen one as the part of a form and as a whole body', async () => {
        const local = { id: 'f1' };
        const form = await formSent([fileField('doc', { local })]);
        const binary = await requestBodyBytes(
            { root, ...ASKING },
            { type: 'binary', file: '', local },
            [],
        );

        expect(form).toContain('filename="tea.txt"');
        expect(form).toContain('green');
        expect(new TextDecoder().decode(heldOf(binary.bytes))).toBe('green');
    });

    it('sends a part for each file handed to a field, in the place of its rows', async () => {
        const handed = new Map([['doc', [join(base, 'tea.txt'), join(base, 'milk.txt')]]]);
        const sent = await formSent(
            [
                fileField('doc', { contentType: 'text/csv' }),
                { key: 'name', value: 'Ana', kind: 'text' },
                fileField('doc'),
                fileField('doc'),
            ],
            handed,
        );

        expect(sent.match(/name="doc"/g)).toHaveLength(2);
        expect(sent).toMatch(/filename="tea.txt"\r\nContent-Type: text\/csv/);
        expect(sent).toContain('filename="milk.txt"');
        expect(sent).toContain('name="name"');
    });

    it('takes the type of its one row for every file handed to it', async () => {
        const handed = new Map([['doc', [join(base, 'tea.txt'), join(base, 'milk.txt')]]]);
        const sent = await formSent([fileField('doc', { contentType: 'text/csv' })], handed);

        expect(sent.match(/Content-Type: text\/csv/g)).toHaveLength(2);
    });

    it('sends the file handed to the body', async () => {
        const given = { fields: new Map(), body: join(base, 'milk.txt') };
        const { bytes } = await requestBodyBytes(
            { root, ...ASKING, given },
            { type: 'binary', file: '' },
            [],
        );

        expect(new TextDecoder().decode(heldOf(bytes))).toBe('white');
    });
});
