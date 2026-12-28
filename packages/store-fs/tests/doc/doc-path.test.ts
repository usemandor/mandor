import { join } from 'node:path';

import { IdError } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { docLevelFile, docPlaces, docRepoPath } from '../../src/index.js';

const ROOT = join('C:', 'repos', 'mi-repo');
const WORKSPACE = 'eventos-de-pagos';

describe('naming a doc the way git names it', () => {
    /** Git is asked about a file by the path the history has, not the one the machine has. */
    it('gives the path from the root with forward slashes', () => {
        expect(docRepoPath(ROOT, WORKSPACE, 'notas.md')).toBe(
            'workspaces/eventos-de-pagos/docs/notas.md',
        );
    });

    it('keeps the order of a level in docs.yaml at the top and in folder.yaml below', () => {
        const docs = join(ROOT, 'workspaces', WORKSPACE, 'docs');

        expect(docLevelFile(ROOT, WORKSPACE, '')).toBe(join(docs, 'docs.yaml'));
        expect(docLevelFile(ROOT, WORKSPACE, 'guias')).toBe(join(docs, 'guias', 'folder.yaml'));
    });

    it('refuses a name that climbs out of the docs folder', () => {
        expect(() => docRepoPath(ROOT, WORKSPACE, '../mandor.yaml')).toThrow(IdError);
    });

    it('names once each of the folders and order files a change of the tree touches', () => {
        expect(docPlaces(ROOT, WORKSPACE, 'guias', 'docs.yaml', 'guias')).toEqual([
            'workspaces/eventos-de-pagos/docs/guias',
            'workspaces/eventos-de-pagos/docs/docs.yaml',
        ]);
    });
});
