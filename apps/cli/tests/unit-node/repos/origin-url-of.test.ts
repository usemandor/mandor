import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { originUrlOf } from '../../../src/repos/origin-url-of.js';

let base: string;

beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'mandor-origin-url-'));
    await mkdir(join(base, 'bare.git'));
    await mkdir(join(base, 'work', '.git'), { recursive: true });
});

afterEach(async () => {
    await rm(base, { force: true, maxRetries: 5, recursive: true });
});

describe('the url an agent may add an origin under', () => {
    it('names the folder of a bare repository as a file url', async () => {
        const bare = join(base, 'bare.git');

        await expect(originUrlOf(bare)).resolves.toBe(pathToFileURL(bare).toString());
        await expect(originUrlOf(pathToFileURL(bare).toString())).resolves.toBe(
            pathToFileURL(bare).toString(),
        );
    });

    it.each([
        'https://example.invalid/team/api.git',
        'ssh://git@example.invalid/team/api.git',
        'git@example.invalid:team/api.git',
    ])('keeps %s as it was written', async (url) => {
        await expect(originUrlOf(` ${url} `)).resolves.toBe(url);
    });

    it.each([
        'https://person:ghp_abcdef123456@example.invalid/api.git',
        'https://ghp_abcdef123456@example.invalid/api.git',
        'ssh://git:hunter2secret@example.invalid/api.git',
    ])('refuses a url that carries a secret, without saying it back (%#)', async (url) => {
        const refused = originUrlOf(url);

        await expect(refused).rejects.toThrow('adds this origin in the Mandor app');
        await expect(refused).rejects.not.toThrow(/ghp_abcdef123456|hunter2secret/u);
    });

    it.each(['http://example.invalid/api.git', 'team/api.git', '~/repos/api.git'])(
        'refuses %s, which no origin can have',
        async (url) => {
            await expect(originUrlOf(url)).rejects.toThrow('give https://');
        },
    );

    it('says why a working copy cannot be synchronized', async () => {
        await expect(originUrlOf(join(base, 'work'))).rejects.toThrow('working copy');
        await expect(originUrlOf(join(base, 'work', '.git'))).rejects.toThrow('working copy');
    });

    it('refuses a folder that is not there', async () => {
        await expect(originUrlOf(join(base, 'nowhere'))).rejects.toThrow('no folder');
    });
});
