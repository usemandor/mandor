import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readCurl } from '../../../src/send/curl-command.js';
import { curlWithFiles } from '../../../src/send/curl-files.js';

let dir: string;

const URL_ = 'https://api.example.com';

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-curl-files-'));
    await writeFile(join(dir, 'a.json'), '{\n"a": 1\n}');
});

afterEach(() => rm(dir, { recursive: true, maxRetries: 10, force: true }));

function read(words: string[], stdin = 'from stdin', commandFromStdin = false) {
    return curlWithFiles(words, readCurl(words), {
        stdin: () => Promise.resolve(stdin),
        signal: new AbortController().signal,
        commandFromStdin,
    });
}

describe('the files a command of mandor send names', () => {
    it('reads into the body a file the data takes as text, without its line breaks', async () => {
        const sent = await read(['-d', `@${join(dir, 'a.json')}`, URL_]);

        expect(JSON.stringify(sent.request.body)).toContain('{\\"a\\": 1}');
        expect(sent.notices).toEqual([]);
        expect(sent.files.given?.body).toBeUndefined();
    });

    it('reads the data curl takes from stdin', async () => {
        const sent = await read(['-d', '@-', URL_], 'sku=tea');

        expect(JSON.stringify(sent.request.body)).toContain('tea');
    });

    it('sends as their bytes the file of the whole body and those of a form', async () => {
        const file = join(dir, 'a.json');
        const whole = await read(['--data-binary', `@${file}`, URL_]);
        const form = await read(['-F', `doc=@${file}`, '-F', `doc=@${file}`, URL_]);

        expect(whole.files.given?.body).toBe(file);
        expect(form.files.given?.fields).toEqual(new Map([['doc', [file, file]]]));
    });

    it('fails on a file that is not there, and on stdin read twice', async () => {
        const missing = join(dir, 'none');

        await expect(read(['-d', `@${missing}`, URL_])).rejects.toThrow(/none/u);
        await expect(read(['-F', `doc=@${missing}`, URL_])).rejects.toThrow(/none/u);
        await expect(read(['-d', '@-', URL_], '', true)).rejects.toThrow(/stdin/u);
    });
});
