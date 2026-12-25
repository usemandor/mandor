import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { knownText, rememberGone } from '../../src/repo/known-texts.js';
import {
    forgetLandings,
    isChangedSinceLanded,
    isLanded,
    rememberLanded,
} from '../../src/repo/landed-folders.js';
import { tempRepo } from './support/temp-repo.js';

const FILE = 'orders/old/one.yaml';

const repo = tempRepo();

beforeEach(async () => {
    await mkdir(join(repo.root(), 'orders', 'old'), { recursive: true });
    await repo.write(FILE, 'one\n');
    await rememberLanded(repo.root(), ['orders']);
});

function isChanged(path = FILE): Promise<boolean> {
    return isChangedSinceLanded(repo.root(), path);
}

describe('a folder an import added', () => {
    it('is known with all it holds, and not one of its texts is kept', async () => {
        expect(isLanded(repo.root(), FILE)).toBe(true);
        expect(isLanded(repo.root(), 'orders')).toBe(true);
        expect(isLanded(repo.root(), 'orders-2/one.yaml')).toBe(false);
        expect(knownText(repo.root(), FILE)).toBeUndefined();
        await expect(isChanged()).resolves.toBe(false);
    });

    it('holds a change once somebody writes to one of its files, or adds one', async () => {
        await repo.write('orders/new.yaml', 'new\n');

        await vi.waitFor(async () => {
            // The disk dates a write by ticks: one made in the tick of the landing is made again.
            await repo.write(FILE, 'two\n');
            await repo.write('orders/new.yaml', 'new\n');
            await expect(isChanged()).resolves.toBe(true);
            await expect(isChanged('orders/new.yaml')).resolves.toBe(true);
        });
    });

    it('holds a change when a file is taken away, unless the app took it', async () => {
        await rm(join(repo.root(), 'orders', 'old'), { recursive: true });
        await expect(isChanged()).resolves.toBe(true);

        rememberGone(repo.root(), 'orders/old');
        await expect(isChanged()).resolves.toBe(false);

        await mkdir(join(repo.root(), 'orders', 'old'));
        await repo.write(FILE, 'one\n');
        await expect(isChanged()).resolves.toBe(true);
    });

    it('says nothing of its folders: their files report themselves', async () => {
        await repo.write('orders/old/two.yaml', 'two\n');

        await expect(isChanged('orders/old')).resolves.toBe(false);
    });

    it('is forgotten with the origin, and one that is not there is not noted', async () => {
        await rememberLanded(repo.root(), ['gone']);
        expect(isLanded(repo.root(), 'gone/one.yaml')).toBe(false);

        forgetLandings(repo.root());
        expect(isLanded(repo.root(), FILE)).toBe(false);
    });
});
