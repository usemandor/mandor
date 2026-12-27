import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { beforeEach, describe, expect, it } from 'vitest';

import { stagedApart } from '../../src/repo/staged-apart.js';
import { tempRepo } from './support/temp-repo.js';

const repo = tempRepo();

/** More than one call of git can name, so they are staged in more than one part. */
const NAMES = Array.from({ length: 200 }, (_, at) => `notes/${String(at).padStart(120, '0')}`);

async function staged(): Promise<number> {
    return (await repo.dirty()).split('\n').filter((line) => line.startsWith('A ')).length;
}

function whole(part: readonly string[]): Promise<string[]> {
    return Promise.resolve([...part]);
}

describe('handing git a large commit in parts', () => {
    beforeEach(async () => {
        await mkdir(join(repo.root(), 'notes'));
        await Promise.all(NAMES.map((name) => repo.write(name, 'x\n')));
    });

    it('stages every part and says it went through', async () => {
        await expect(
            stagedApart(repo.root(), {
                paths: () => whole(NAMES),
                still: whole,
                stopped: () => false,
            }),
        ).resolves.toBe(true);
        await expect(staged()).resolves.toBe(NAMES.length);
    });

    it('stages of each part only what may still go', async () => {
        await stagedApart(repo.root(), {
            paths: () => whole(NAMES),
            still: (part) => Promise.resolve(part.slice(1)),
            stopped: () => false,
        });

        await expect(staged()).resolves.toBeLessThan(NAMES.length);
    });

    it('stops between two parts when told to', async () => {
        let asked = 0;

        await expect(
            stagedApart(repo.root(), {
                paths: () => whole(NAMES),
                still: whole,
                stopped: () => asked++ > 0,
            }),
        ).resolves.toBe(false);
        await expect(staged()).resolves.toBeLessThan(NAMES.length);
    });
});
