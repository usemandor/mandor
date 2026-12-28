import { describe, expect, it } from 'vitest';

import { commitAll } from '../../src/repo/commit-all.js';
import { deletionsOf } from '../../src/undo/deletions-of.js';
import { undoChange } from '../../src/undo/undo-change.js';
import { origins, read, saved, WS } from '../support/origin.js';

const origin = origins();

const BRACKETS = `${WS}/docs/[a].md`;
const PLAIN = `${WS}/docs/a.md`;

const here = { area: 'doc', workspaceId: 'shop' } as const;

describe('taking back the deletion of a doc with brackets in its name', () => {
    it('leaves the doc its name would match as a pattern as it is today', async () => {
        const { root } = await origin();

        await saved(root, { [BRACKETS]: 'brackets\n', [PLAIN]: 'old\n' });

        const id = await saved(root, { [BRACKETS]: null });

        await saved(root, { [PLAIN]: 'new\n' });
        await undoChange(root, id, {});
        await commitAll(root, 'restore');

        expect(await read(root, BRACKETS)).toBe('brackets\n');
        expect(await read(root, PLAIN)).toBe('new\n');
    });
});

describe('looking for the deletion of a doc', () => {
    it('does not take the deletion of another for it', async () => {
        const { root } = await origin();

        await saved(root, { [BRACKETS]: 'brackets\n', [PLAIN]: 'plain\n' });
        await saved(root, { [PLAIN]: null });

        expect(await deletionsOf(root, [{ ...here, name: '[a].md' }])).toEqual(new Map());
        expect(await deletionsOf(root, [{ ...here, name: '?.md' }])).toEqual(new Map());
        expect(await deletionsOf(root, [{ ...here, name: '*.md' }])).toEqual(new Map());
    });
});
