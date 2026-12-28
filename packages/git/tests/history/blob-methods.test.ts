import { describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { blobMethods } from '../../src/history/blob-methods.js';
import { CREATE, origins, SHOW } from '../support/origin.js';

const origin = origins();

describe('the method of each request as it was saved (blob-methods)', () => {
    it('reads many at once, leaving out the ones that name none', async () => {
        const { root } = await origin();
        const posted = await run(['rev-parse', `HEAD:${CREATE}`], root);
        const bare = await run(['rev-parse', `HEAD:${SHOW}`], root);

        await expect(blobMethods(root, [posted, bare, posted])).resolves.toEqual(
            new Map([[posted, 'POST']]),
        );
    });

    it('asks git nothing for no request', async () => {
        const { root } = await origin();

        await expect(blobMethods(root, [])).resolves.toEqual(new Map());
    });
});
