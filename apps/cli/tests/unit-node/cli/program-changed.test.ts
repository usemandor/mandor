import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { programWatch } from '../../../src/cli/program-changed.js';

let folder: string;
let program: string;

beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'mandor-program-'));
    program = join(folder, 'mandor.mjs');
    await writeFile(program, 'one');
});

afterEach(async () => {
    await rm(folder, { recursive: true, maxRetries: 10, force: true });
});

describe('the file the program runs from', () => {
    it('is unchanged until it is written again', async () => {
        const changed = programWatch(program);
        const before = changed();

        await utimes(program, new Date(0), new Date(0));

        expect(before).toBe(false);
        expect(changed()).toBe(true);
    });

    it('is changed once it is gone', async () => {
        const changed = programWatch(program);

        await rm(program);

        expect(changed()).toBe(true);
    });
});
