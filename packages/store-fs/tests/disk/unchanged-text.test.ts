import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ChangedOnDiskError } from '../../src/disk/changed-on-disk-error.js';
import { contentHashOf } from '../../src/disk/content-hash.js';
import { unchangedText } from '../../src/disk/unchanged-text.js';

const READ = 'name: Pedidos\n';

let dir: string;
let path: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-unchanged-'));
    path = join(dir, 'item.yaml');

    await writeFile(path, READ);
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

describe('the text of a file that must not have changed since it was read', () => {
    it('is the text on disk when it still hashes to what was read', async () => {
        expect(await unchangedText(path, contentHashOf(READ))).toBe(READ);
    });

    /** Another process saved in between: what it wrote is what must survive. */
    it('is a refusal naming the file when another writer changed it', async () => {
        await writeFile(path, 'name: Pedidos de hoy\n');

        const refusal = unchangedText(path, contentHashOf(READ));

        await expect(refusal).rejects.toBeInstanceOf(ChangedOnDiskError);
        await expect(refusal).rejects.toMatchObject({ path, name: 'ChangedOnDiskError' });
        expect(await readFile(path, 'utf8')).toBe('name: Pedidos de hoy\n');
    });

    it('is a refusal when the file is gone', async () => {
        await rm(path);

        await expect(unchangedText(path, contentHashOf(READ))).rejects.toBeInstanceOf(
            ChangedOnDiskError,
        );
    });

    it('lets any other failure of the read through as it left the disk', async () => {
        await expect(unchangedText(dir, contentHashOf(READ))).rejects.not.toBeInstanceOf(
            ChangedOnDiskError,
        );
    });
});
