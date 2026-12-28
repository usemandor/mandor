import { describe, expect, it } from 'vitest';

import type { ChangedFile } from '../../src/history/history-entry.js';
import { selectedFiles } from '../../src/undo/selected-files.js';
import { COL, CREATE, GUIDE, SHOW, WS } from '../support/origin.js';

const COLLECTION = `${COL}/collection.yaml`;
const ORDER = `${WS}/docs/docs.yaml`;
const SCHEMA = `${WS}/connections/live.yaml`;
const SDL = `${WS}/connections/live.graphql`;

function file(path: string, status: ChangedFile['status'] = 'deleted'): ChangedFile {
    return { path, status, before: 'a', after: 'b' };
}

function paths(all: readonly ChangedFile[], asked?: string[]): string[] {
    return selectedFiles(all, asked).map((each) => each.path);
}

describe('the files of a change that taking it back means', () => {
    it('is all of it but what the origin keeps about itself and the lists of order', () => {
        const all = [file('mandor.yaml'), file('.gitignore'), file(ORDER), file(GUIDE)];

        expect(paths(all)).toEqual([GUIDE]);
        expect(paths([file('mandor.yaml'), file(ORDER)])).toEqual([ORDER]);
    });

    it('brings what a container held only the way the container went', () => {
        const all = [file(COLLECTION), file(CREATE), file(SHOW, 'modified'), file(GUIDE)];

        expect(paths(all, [COLLECTION])).toEqual([COLLECTION, CREATE]);
        expect(paths([file(COLLECTION, 'modified'), file(CREATE)], [COLLECTION])).toEqual([
            COLLECTION,
        ]);
    });

    it('brings the SDL of a schema with it', () => {
        expect(paths([file(SCHEMA), file(SDL), file(GUIDE)], [SCHEMA])).toEqual([SCHEMA, SDL]);
    });

    it('never takes what the origin keeps about itself, asked for or not', () => {
        expect(paths([file('mandor.yaml'), file(GUIDE)], ['mandor.yaml'])).toEqual([]);
    });
});
