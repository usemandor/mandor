import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { blobText } from '../../src/repo/blob-text.js';
import { mergeRemote } from '../../src/repo/merge-remote.js';
import { mergeTrees, type TreeBlobs } from '../../src/repo/merge-trees.js';
import { divergences, SEED, type Divergence } from '../support/diverge.js';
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

/** The text of `path` on one side, or `null` when that side has no such file. */
async function textIn(tree: TreeBlobs, path: string): Promise<string | null> {
    const id = tree.get(path);

    return id === undefined ? null : blobText(pair.mine, id);
}

describe('the three sides of an open merge (merge-trees, blob-text)', () => {
    it('reads what both sides came from, what this side holds and what the origin holds', async () => {
        pair = await diverge({ 'a.txt': null }, { 'a.txt': 'one\ntwo\nTHREE\n', 'c d.txt': 'x\n' });
        await mergeRemote(pair.mine);

        const { base, ours, theirs } = await mergeTrees(pair.mine);

        expect(await textIn(base, 'a.txt')).toBe(SEED['a.txt']);
        expect(await textIn(ours, 'a.txt')).toBeNull();
        expect(await textIn(theirs, 'a.txt')).toBe('one\ntwo\nTHREE\n');
        expect(await textIn(theirs, 'c d.txt')).toBe('x\n');
        expect(await textIn(base, 'c d.txt')).toBeNull();
    });
});
