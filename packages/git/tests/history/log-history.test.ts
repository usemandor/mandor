import { describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { logHistory } from '../../src/history/log-history.js';
import { committed, COL, origins, read, saved, SHOW } from '../support/origin.js';

const origin = origins();

describe('the changes git finds in the work', () => {
    /** `history-paths` says what the work of a person is. */
    it('reads the manifest, the globals and the workspaces, and nothing else', async () => {
        const { root } = await origin();

        await committed(root, {
            'mandor.yaml': 'name: Otro\n',
            'globals.yaml': 'variables: []\n',
            'README.md': '# mine\n',
            '.gitignore': 'x\n',
        });

        const [entry] = await logHistory(root, ['--max-count=1']);

        expect(entry?.files.map((file) => file.path)).toEqual(['globals.yaml', 'mandor.yaml']);
    });

    it('reads a move as one file leaving and another arriving, renames asked for or not', async () => {
        const { root } = await origin();
        const text = await read(root, SHOW);

        await run(['config', 'diff.renames', 'true'], root);
        await saved(root, { [SHOW]: null, [`${COL}/done/show.yaml`]: text });

        const [entry] = await logHistory(root, ['--max-count=1']);

        expect(entry?.files.map((file) => file.status)).toEqual(['added', 'deleted']);
    });

    it('leaves the merges out and keeps what each side of them did', async () => {
        const { root } = await origin();

        await run(['checkout', '-q', '-b', 'side'], root);

        const theirs = await saved(root, { [SHOW]: null });

        await run(['checkout', '-q', 'main'], root);

        const ours = await saved(root, { 'globals.yaml': 'variables: []\n' });

        await run(['merge', '-q', '--no-ff', '-m', 'merge', 'side'], root);

        const ids = (await logHistory(root, [])).map((entry) => entry.id);

        expect(ids).toEqual(expect.arrayContaining([theirs, ours]) as unknown);
        expect(ids).not.toContain(await run(['rev-parse', 'HEAD'], root));
    });

    it('narrows to the paths it is given', async () => {
        const { root } = await origin();

        await saved(root, { 'globals.yaml': 'variables: []\n' });

        const entries = await logHistory(root, [], [SHOW]);

        expect(entries.map((entry) => entry.files.map((file) => file.path))).toEqual([[SHOW]]);
    });
});
