import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { hasConflict } from '../../src/conflict/has-conflict.js';
import { writeConflict } from '../../src/conflict/write-conflict.js';
import { recordOf } from './conflict-fixture.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-has-conflict-'));
});

afterEach(async () => {
    await rm(root, { force: true, recursive: true, maxRetries: 10 });
});

describe('whether a clash waits on a file (has-conflict)', () => {
    it('says yes for the file of a record and no for any other', async () => {
        await expect(hasConflict(root, 'a.yaml')).resolves.toBe(false);

        await writeConflict(root, recordOf('a.yaml'));

        await expect(hasConflict(root, 'a.yaml')).resolves.toBe(true);
        await expect(hasConflict(root, 'b.yaml')).resolves.toBe(false);
    });
});
