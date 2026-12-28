import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    ACTIVE_ORIGIN_FILE,
    forgetActiveOrigin,
    readActiveOrigin,
    writeActiveOrigin,
} from '../../src/origin/active-origin-file.js';

let userData: string;

beforeEach(async () => {
    userData = await mkdtemp(join(tmpdir(), 'mandor-active-'));
});

afterEach(async () => {
    await rm(userData, { recursive: true, maxRetries: 10, force: true });
});

describe('the origin the app was left in', () => {
    it('is nothing before the first choice', async () => {
        expect(await readActiveOrigin(userData)).toBeNull();
    });

    it('is the last one written', async () => {
        await writeActiveOrigin(userData, 'local');
        await writeActiveOrigin(userData, 'team');

        expect(await readActiveOrigin(userData)).toBe('team');
    });

    it('fails on a file that names no origin', async () => {
        for (const broken of ['{', '{}', '{"id":"../up"}']) {
            await writeFile(join(userData, ACTIVE_ORIGIN_FILE), broken, 'utf8');

            await expect(readActiveOrigin(userData)).rejects.toThrow();
        }
    });

    it('forgets the choice only when it names the origin given', async () => {
        await writeActiveOrigin(userData, 'team');
        await forgetActiveOrigin(userData, 'other');

        expect(await readActiveOrigin(userData)).toBe('team');

        await forgetActiveOrigin(userData, 'team');

        expect(await readActiveOrigin(userData)).toBeNull();
    });

    it('forgets nothing of a file that names no origin', async () => {
        const file = join(userData, ACTIVE_ORIGIN_FILE);

        await writeFile(file, '{', 'utf8');
        await forgetActiveOrigin(userData, 'team');

        expect(await readFile(file, 'utf8')).toBe('{');
    });
});
