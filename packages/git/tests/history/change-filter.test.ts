import { describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { isNarrowed, keptBy, type ChangeFilter } from '../../src/history/change-filter.js';
import type { HistoryEntry } from '../../src/history/history-entry.js';
import { logHistory } from '../../src/history/log-history.js';
import { COL, committed, CREATE, origins, read, saved, SHOW } from '../support/origin.js';

const origin = origins();

/** The ids of the changes a list asked for keeps, out of all there are. */
async function kept(root: string, filter: Partial<ChangeFilter>): Promise<string[]> {
    const entries: HistoryEntry[] = await logHistory(root, []);
    const picked = await keptBy(root, { show: 'all', query: '', ...filter })(entries);

    return picked.map((entry) => entry.id);
}

describe('what picks the changes of a list', () => {
    it('narrows only with something else than all and words that are not blank', () => {
        expect(isNarrowed({ show: 'all', query: '  ' })).toBe(false);
        expect(isNarrowed({ show: 'all', query: 'a' })).toBe(true);
        expect(isNarrowed({ show: 'mine', query: '' })).toBe(true);
    });

    it('leaves out a change that only touched what the origin keeps about itself', async () => {
        const { root } = await origin();
        const all = await kept(root, {});

        await committed(root, { 'mandor.yaml': 'name: Otro\n', '.gitignore': '.mandor/\nx\n' });

        expect(await kept(root, {})).toEqual(all);
    });

    it('finds words without accents or case in the name before, the name after or the author', async () => {
        const { root } = await origin();
        const id = await saved(root, { [CREATE]: 'name: Catálogo\n' });

        expect(await kept(root, { query: '  CATALOGO ' })).toEqual([id]);
        expect(await kept(root, { query: 'crear' })).toContain(id);

        await run(['commit', '-q', '--amend', '--no-edit', '--author=Ángela <a@test>'], root);

        expect(await kept(root, { query: 'angela' })).toHaveLength(1);
    });

    it('takes a move for no deletion', async () => {
        const { root } = await origin();
        const text = await read(root, SHOW);

        await saved(root, { [SHOW]: null, [`${COL}/done/show.yaml`]: text });

        expect(await kept(root, { show: 'deleted' })).toEqual([]);

        const id = await saved(root, { [CREATE]: null });

        expect(await kept(root, { show: 'deleted' })).toEqual([id]);
    });
});
