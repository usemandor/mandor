import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { mergeRemote } from '../../src/repo/merge-remote.js';
import { sideChange } from '../../src/repo/side-change.js';
import { divergences, type Divergence } from '../support/diverge.js';
import { withFixedIdentity } from '../support/git-environment.js';
import { removeRepo } from '../support/repo.js';

const diverge = divergences();

let pair: Divergence;

beforeEach(() => {
    withFixedIdentity();
});

afterEach(async () => {
    await removeRepo(pair.repo);
});

describe('who made each side of an open merge (side-change)', () => {
    it('gives the author and date of the commit of that side alone', async () => {
        pair = await diverge({ 'a.txt': 'mine\n' }, { 'a.txt': 'theirs\n' });
        await mergeRemote(pair.mine);

        const theirs = await sideChange(pair.mine, 'a.txt', 'MERGE_HEAD');

        expect(theirs?.author).toBe('Mandor Test');
        expect(Number.isNaN(Date.parse(theirs?.at ?? ''))).toBe(false);
        expect(await sideChange(pair.mine, 'b.txt', 'HEAD')).toBeNull();
    });

    it('answers nothing when no merge is open', async () => {
        pair = await diverge({ 'a.txt': 'mine\n' }, { 'a.txt': 'theirs\n' });

        expect(await sideChange(pair.mine, 'a.txt', 'HEAD')).toBeNull();
    });

    it('names nobody for a machine that has no name of its own', async () => {
        process.env['GIT_AUTHOR_NAME'] = 'Mandor';
        pair = await diverge({ 'a.txt': 'mine\n' }, { 'a.txt': 'theirs\n' });
        await mergeRemote(pair.mine);

        const ours = await sideChange(pair.mine, 'a.txt', 'HEAD');

        expect(ours).toEqual({ at: ours?.at });
    });
});
