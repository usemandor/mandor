import { describe, expect, it } from 'vitest';

import { changeTitle, namedFiles, sidesOf } from '../../src/history/change-title.js';
import type { ChangedFile, HistoryEntry } from '../../src/history/history-entry.js';
import { COL, CREATE, GUIDE, SHOW } from '../support/origin.js';

const WORKSPACES = ['workspaces/shop/workspace.yaml', 'workspaces/blog/workspace.yaml'];

function changed(path: string, status: ChangedFile['status']): ChangedFile {
    const before = status === 'added' ? null : `${path}:before`;
    const after = status === 'deleted' ? null : `${path}:after`;

    return { path, status, before, after };
}

function entry(files: ChangedFile[], message = 'update files'): HistoryEntry {
    return { id: 'a1', parent: 'a0', author: 'Tess', email: 't@test', at: '', message, files };
}

describe('what a change is called', () => {
    it('keeps the old name of a thing whose new text carries none', () => {
        const names = new Map([[`${CREATE}:before`, 'Crear']]);

        expect(changeTitle(entry([changed(CREATE, 'modified')]), names)).toMatchObject({
            verb: 'edit',
            name: 'Crear',
            from: '',
        });
    });

    it('is emptying only for the delete of workspaces its message says so', () => {
        const gone = WORKSPACES.map((path) => changed(path, 'deleted'));

        expect(changeTitle(entry(gone, 'empty repo\n\nbody'), new Map())).toMatchObject({
            verb: 'empty',
            what: null,
            name: '',
            count: 2,
        });
        expect(changeTitle(entry(gone, 'delete workspaces'), new Map()).verb).toBe('delete');
        expect(changeTitle(entry([changed(CREATE, 'deleted')], 'empty repo'), new Map()).verb).toBe(
            'delete',
        );
    });

    it('says a change took another back only for a whole trailer line', () => {
        const files = [changed(CREATE, 'modified')];
        const undid = entry(files, 'x\n\nMandor-Undoes: revert 0af3');
        const quoted = entry(files, 'see Mandor-Undoes: revert 0af3');

        expect(changeTitle(undid, new Map()).undoes).toBe('revert');
        expect(changeTitle(quoted, new Map()).undoes).toBeNull();
    });

    it('asks for both texts of the one thing it names, the one after first', () => {
        const file = changed(CREATE, 'modified');

        expect(namedFiles(entry([file]))).toEqual([
            { path: CREATE, blob: `${CREATE}:after` },
            { path: CREATE, blob: `${CREATE}:before` },
        ]);
        expect(sidesOf(changed(GUIDE, 'deleted'))).toEqual([
            { path: GUIDE, blob: `${GUIDE}:before` },
        ]);
    });

    it('asks for no text when it is about several, or about nothing', () => {
        const two = [CREATE, SHOW].map((path) => changed(path, 'deleted'));

        expect(namedFiles(entry(two))).toEqual([]);
        expect(namedFiles(entry([]))).toEqual([]);
        expect(changeTitle(entry([changed(`${COL}/x.yaml`, 'added')]), new Map()).name).toBe('');
    });
});
