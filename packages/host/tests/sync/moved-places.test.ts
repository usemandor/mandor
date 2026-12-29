import { describe, expect, it } from 'vitest';

import { movedPlaces } from '../../src/sync/moved-places.js';

const ROOT = 'workspaces/pagos/collections/c1';

function tree(...paths: string[]): Map<string, string> {
    return new Map(paths.map((path) => [`${ROOT}/${path}`, path]));
}

describe('where each file of a merge ends (moved-places)', () => {
    it('takes a file to where its name went', () => {
        const place = movedPlaces({
            base: tree('a.yaml'),
            ours: tree('a.yaml'),
            theirs: tree('f/a.yaml'),
        });

        expect(place(`${ROOT}/a.yaml`)).toBe(`${ROOT}/f/a.yaml`);
    });

    it('takes a shared response to where its file went, as a model', () => {
        const base = 'workspaces/pagos/models/NotFound.response.yaml';
        const moved = 'workspaces/pagos/models/errors/NotFound.response.yaml';
        const place = movedPlaces({
            base: new Map([[base, '1']]),
            ours: new Map([[base, '2']]),
            theirs: new Map([[moved, '1']]),
        });

        expect(place(base)).toBe(moved);
    });

    it('moves nothing when a name is in two new places', () => {
        const place = movedPlaces({
            base: tree('a.yaml'),
            ours: tree('f/a.yaml', 'g/a.yaml'),
            theirs: tree('a.yaml'),
        });

        expect(place(`${ROOT}/a.yaml`)).toBe(`${ROOT}/a.yaml`);
    });

    it('takes what is new under a moved folder with it, and only under it', () => {
        const place = movedPlaces({
            base: tree('f/folder.yaml'),
            ours: tree('g/f/folder.yaml'),
            theirs: tree('f/folder.yaml', 'f/new.yaml'),
        });

        expect(place(`${ROOT}/f/new.yaml`)).toBe(`${ROOT}/g/f/new.yaml`);
        expect(place(`${ROOT}/fx/new.yaml`)).toBe(`${ROOT}/fx/new.yaml`);
    });

    it('leaves alone what lives outside the collections', () => {
        const env = 'workspaces/pagos/environments/dev.yaml';
        const place = movedPlaces({
            base: new Map([[env, '1']]),
            ours: new Map([['workspaces/pagos/environments/old/dev.yaml', '1']]),
            theirs: new Map([[env, '1']]),
        });

        expect(place(env)).toBe(env);
    });
});
