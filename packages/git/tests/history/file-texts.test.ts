import { describe, expect, it } from 'vitest';

import { fileTexts } from '../../src/history/file-texts.js';
import { committed, COL, environment, origins, QA, read, saved, SHOW } from '../support/origin.js';

const origin = origins();

describe('the texts of one thing of a change', () => {
    it('reads a moved thing from where it was to where it is', async () => {
        const { root } = await origin();
        const text = await read(root, SHOW);
        const id = await saved(root, {
            [SHOW]: null,
            [`${COL}/done/show.yaml`]: `${String(text)}method: GET\n`,
        });

        expect(await fileTexts(root, id, 0)).toEqual({
            before: text,
            after: `${String(text)}method: GET\n`,
        });
    });

    it('is null for a place the change does not have', async () => {
        const { root } = await origin();
        const id = await saved(root, { [SHOW]: null });

        expect(await fileTexts(root, id, 1)).toBeNull();
        expect(await fileTexts(root, '0'.repeat(40), 0)).toBeNull();
    });

    it('hides the old value of a variable marked secret as its file moved', async () => {
        const { root } = await origin();

        await committed(root, { [QA]: environment('s3cr3t', false) });

        const id = await committed(root, {
            [QA]: null,
            'workspaces/blog/environments/qa.yaml': environment('""', true),
        });

        expect(await fileTexts(root, id, 0)).toEqual({
            before: environment('""', false),
            after: environment('""', true),
        });
    });
});
