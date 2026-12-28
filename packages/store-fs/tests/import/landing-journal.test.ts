import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readJournal, writeJournal } from '../../src/import/landing-journal.js';

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-journal-'));
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

describe('the journal of a landing', () => {
    it('reads back what was written, and nothing where none was', async () => {
        const places = [{ path: join('workspaces', 'ws'), existed: false }];

        expect(await readJournal(dir)).toBeUndefined();

        await writeJournal(dir, places);

        expect(await readJournal(dir)).toEqual(places);
    });

    it('does not read one that names a place outside the repo', async () => {
        await writeJournal(dir, [{ path: join('..', 'out'), existed: true }]);

        expect(await readJournal(dir)).toBe('unknown');
    });
});
