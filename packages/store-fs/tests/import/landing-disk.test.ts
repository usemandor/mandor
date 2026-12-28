import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { LANDING_DISK } from '../../src/import/landing-disk.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-disk-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('the moves of a landing', () => {
    it('moves a folder with what it holds, and forgets a file', async () => {
        await mkdir(join(root, 'api'));
        await writeFile(join(root, 'api', 'a.yaml'), 'a', 'utf8');

        await LANDING_DISK.move(join(root, 'api'), join(root, 'web'));
        await LANDING_DISK.forget(join(root, 'web', 'a.yaml'));

        expect(await readdir(root)).toEqual(['web']);
        expect(await readdir(join(root, 'web'))).toEqual([]);
    });

    it('answers with the code of a refusal that will not pass', async () => {
        await expect(
            LANDING_DISK.move(join(root, 'nowhere'), join(root, 'else')),
        ).rejects.toMatchObject({ code: 'ENOENT' });
    });
});
