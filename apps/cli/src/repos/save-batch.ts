import { inRepoTurn } from '@mandor/store-fs';

import { commitOwedWrites } from './owed-commits.js';
import { refusalOf } from './refusal-of.js';
import type { WriteBatch } from './write-batch.js';

/**
 * Saves what a batch wrote, in the turn of each repo. Why a repo refused is returned, and its
 * writes stay owed: the next command saves them, or the app when it opens.
 */
export async function saveBatch({ roots }: WriteBatch): Promise<string[]> {
    const refusals: string[] = [];

    for (const [root, release] of roots) {
        const refusal = await inRepoTurn(root, async () => {
            // Let go of in the turn of the commit: nobody else saves its files in between.
            await release();

            return commitOwedWrites(root).catch(refusalOf);
        });

        if (refusal !== undefined) {
            refusals.push(refusal);
        }
    }

    return refusals;
}
