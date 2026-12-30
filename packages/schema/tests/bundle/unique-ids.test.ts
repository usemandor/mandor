import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { refuseRepeatedIds } from '../../src/bundle/unique-ids.js';

/** The refinement alone, on a document of any shape: only the lists it looks at matter. */
const checked = z.looseObject({}).superRefine(refuseRepeatedIds);

type Issue = { path: string; message: string };

function issuesOf(document: unknown): Issue[] {
    const read = checked.safeParse(document);

    return read.success
        ? []
        : read.error.issues.map(({ path, message }) => ({ path: path.join('.'), message }));
}

describe('refuseRepeatedIds', () => {
    it.each([
        ['environments', 'id'],
        ['connections', 'id'],
        ['graphqlSchemas', 'id'],
        ['docs', 'name'],
        ['models', 'name'],
    ])('refuses two entries of %s with one %s, at the second, naming the value', (list, field) => {
        const entry = { [field]: 'staging' };

        expect(issuesOf({ [list]: [entry, { [field]: 'prod' }, entry] })).toEqual([
            { path: `${list}.2.${field}`, message: `"staging" is used by two ${list}` },
        ]);
    });

    it('tells upper from lower case no more than a disk does, and names the value as written', () => {
        expect(issuesOf({ docs: [{ name: 'Notes.md' }, { name: 'notes.md' }] })).toEqual([
            { path: 'docs.1.name', message: '"notes.md" is used by two docs' },
        ]);
        expect(issuesOf({ docs: [{ name: 'notes.md' }, { name: 'NOTES.MD' }] })).toEqual([
            { path: 'docs.1.name', message: '"NOTES.MD" is used by two docs' },
        ]);
    });

    it('gives two issues for three entries of one value, one for each past the first', () => {
        const entries = ['a', 'A', 'a'].map((id) => ({ id }));

        expect(issuesOf({ environments: entries }).map(({ path }) => path)).toEqual([
            'environments.1.id',
            'environments.2.id',
        ]);
    });

    it('counts two groups of repeats apart, and the lists apart from each other', () => {
        const document = {
            environments: [{ id: 'a' }, { id: 'b' }, { id: 'a' }, { id: 'b' }],
            connections: [{ id: 'a' }],
            graphqlSchemas: [{ id: 'a' }],
            docs: [{ name: 'a.md' }],
        };

        expect(issuesOf(document).map(({ path }) => path)).toEqual([
            'environments.2.id',
            'environments.3.id',
        ]);
    });

    it('reports every list that repeats, in the order of the lists', () => {
        const document = {
            docs: [{ name: 'a.md' }, { name: 'a.md' }],
            environments: [{ id: 'a' }, { id: 'a' }],
        };

        expect(issuesOf(document).map(({ path }) => path)).toEqual([
            'environments.1.id',
            'docs.1.name',
        ]);
    });

    it('refuses two empty values like any other: an empty key is still one key', () => {
        expect(issuesOf({ docs: [{ name: '' }, { name: '' }] }).map(({ path }) => path)).toEqual([
            'docs.1.name',
        ]);
    });

    it('lets pass lists with no repeats, lists that are empty and lists the file leaves out', () => {
        expect(issuesOf({})).toEqual([]);
        expect(issuesOf({ environments: [], docs: undefined, connections: undefined })).toEqual([]);
        expect(
            issuesOf({ environments: [{ id: 'dev' }, { id: 'prod' }], docs: [{ name: 'a.md' }] }),
        ).toEqual([]);
    });
});
