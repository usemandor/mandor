import type { ChangeTitle } from '@mandor/git';
import { describe, expect, it } from 'vitest';

import { changeTitleText } from '../../../src/mcp/change-title-text.js';

const TITLE: ChangeTitle = {
    undoes: null,
    verb: 'delete',
    what: 'workspace',
    name: 'Tienda',
    from: '',
    count: 1,
};

describe('the title of a change in words', () => {
    it.each([
        [{}, 'Delete workspace Tienda'],
        [{ what: 'request', name: '', count: 4 }, 'Delete 4 items'],
        [{ verb: 'rename', from: 'Old', name: 'New' }, 'Rename workspace Old to New'],
        [{ verb: 'empty', what: null, name: '' }, 'Empty the origin'],
        [{ verb: 'mixed', what: null, name: '', count: 3 }, 'Change 3 things'],
        [{ undoes: 'restore', verb: 'create' }, 'Restore workspace Tienda'],
        [{ verb: 'edit', what: 'globals', name: '' }, 'Edit globals'],
        [{ verb: 'rename', what: 'model', from: 'Old', name: 'New' }, 'Rename model Old to New'],
        [{ what: 'modelFolder', name: '', count: 2 }, 'Delete 2 model folders'],
    ] as const)('reads %o as %s', (over, text) => {
        expect(changeTitleText({ ...TITLE, ...over })).toBe(text);
    });
});
