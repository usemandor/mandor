import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { deletedBySide } from '../../src/repo/deleted-by-side.js';
import { mergeRemote } from '../../src/repo/merge-remote.js';
import { divergences, SEED, type Divergence } from '../support/diverge.js';
import { withFixedIdentity } from '../support/git-environment.js';
import { removeRepo } from '../support/repo.js';

const diverge = divergences();

let pair: Divergence | null = null;

beforeEach(() => {
    withFixedIdentity();
});

afterEach(async () => {
    if (pair !== null) {
        await removeRepo(pair.repo);
        pair = null;
    }
});

describe('what one side of a merge deleted and the other keeps (deleted-by-side)', () => {
    it('answers each file with the text of the side that has it', async () => {
        pair = await diverge({ 'a.txt': null, 'b.txt': 'mine\n' }, { 'b.txt': null });
        await mergeRemote(pair.mine);

        await expect(deletedBySide(pair.mine, ['a.txt', 'b.txt'])).resolves.toEqual(
            new Map([
                ['a.txt', SEED['a.txt']],
                ['b.txt', 'mine\n'],
            ]),
        );
    });

    it('answers nothing for what both deleted, nor for what is not asked about', async () => {
        pair = await diverge({ 'a.txt': null }, { 'a.txt': null, 'b.txt': null });
        await mergeRemote(pair.mine);

        await expect(deletedBySide(pair.mine, ['a.txt'])).resolves.toEqual(new Map());
    });
});
