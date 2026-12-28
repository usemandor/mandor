import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { newOwner, ownerOf, thisHost, writeOwner } from '../../src/disk/claim-owner.js';

let dir: string;
let claim: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-owner-'));
    claim = join(dir, 'a.lock');
});

afterEach(async () => {
    await rm(dir, { recursive: true, force: true, maxRetries: 10 });
});

describe('the holder a claim names', () => {
    it('reads back what was written, each claim its own', async () => {
        const mine = newOwner();

        await writeOwner(claim, JSON.stringify(mine), 'wx');

        expect(await ownerOf(claim)).toEqual({ ...mine, host: thisHost(), pid: process.pid });
        expect(newOwner().id).not.toBe(mine.id);
        await expect(writeOwner(claim, '', 'wx')).rejects.toThrow('EEXIST');
    });

    it.each(['', '.', '{"host":"a","pid":0,"id":"b"}', '{"pid":1}'])(
        'is nobody when the file says %j',
        async (text) => {
            await writeFile(claim, text);

            expect(await ownerOf(claim)).toBeNull();
        },
    );

    it('tells a claim that is not there', async () => {
        expect(await ownerOf(claim)).toBe('gone');
    });
});
