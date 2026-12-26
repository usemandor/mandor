import { describe, expect, it } from 'vitest';

import { listDocuments } from '../../src/index.js';

const FORMATS = [
    { reads: ['json'] },
    { reads: ['yaml', 'yml'] },
    { reads: ['yml', 'bru', 'json'], roots: ['opencollection.yml', 'bruno.json'] },
];

function inFolder(...paths: string[]) {
    return paths.map((path) => ({ path, bytes: 1, chosen: false }));
}

function byHand(...paths: string[]) {
    return paths.map((path) => ({ path, bytes: 1, chosen: true }));
}

function shapeOf(documents: ReturnType<typeof listDocuments>) {
    return documents.map(({ name, files }) => [name, files.map((file) => file.path)]);
}

const MIXED = inFolder(
    'mix/tienda/x.bru',
    'mix/package.json',
    'mix/tienda/in/y.yml',
    'mix/logo.png',
    'mix/b.json',
    'mix/tienda/bruno.json',
    'mix/api.yaml',
    'mix/tienda/in/opencollection.yml',
    'mix/a.json',
    'mix/tienda/readme.md',
    'mix/cut.json',
);

describe('the documents of what was picked', () => {
    it('makes one of each file some format reads and one of each folder with a root', () => {
        expect(shapeOf(listDocuments(MIXED, FORMATS))).toEqual([
            ['a.json', ['mix/a.json']],
            ['api.yaml', ['mix/api.yaml']],
            ['b.json', ['mix/b.json']],
            ['cut.json', ['mix/cut.json']],
            ['package.json', ['mix/package.json']],
            ['tienda', ['mix/tienda/bruno.json', 'mix/tienda/readme.md', 'mix/tienda/x.bru']],
            ['in', ['mix/tienda/in/opencollection.yml', 'mix/tienda/in/y.yml']],
        ]);
    });

    it('lists them in the same order whatever order the disk gave', () => {
        expect(listDocuments(MIXED.toReversed(), FORMATS)).toEqual(listDocuments(MIXED, FORMATS));
    });

    it('hands back the files it was given, so whoever holds them knows which they are', () => {
        const [only] = MIXED.filter((file) => file.path === 'mix/a.json');

        expect(listDocuments(MIXED, FORMATS)[0]?.files[0]).toBe(only);
    });

    it('answers for a file picked by hand even when no format reads its extension', () => {
        expect(listDocuments(byHand('logo.png', 'notes'), FORMATS)).toEqual([
            { name: 'logo.png', files: byHand('logo.png'), chosen: true },
            { name: 'notes', files: byHand('notes'), chosen: true },
        ]);
    });

    it('takes a root file picked by hand as that file alone', () => {
        expect(shapeOf(listDocuments(byHand('bruno.json', 'a.json'), FORMATS))).toEqual([
            ['a.json', ['a.json']],
            ['bruno.json', ['bruno.json']],
        ]);
    });

    it('reads the extension whatever its case', () => {
        expect(shapeOf(listDocuments(inFolder('mix/A.JSON', 'mix/json'), FORMATS))).toEqual([
            ['A.JSON', ['mix/A.JSON']],
        ]);
    });

    it('keeps two files of one name apart, each with all it was listed with', () => {
        const twins = ['/one/a.json', '/two/a.json'].map((absolute) => ({
            absolute,
            bytes: 1,
            chosen: true,
            path: 'a.json',
        }));

        expect(
            listDocuments(twins, FORMATS).map((each) => each.files.map((file) => file.absolute)),
        ).toEqual([['/one/a.json'], ['/two/a.json']]);
    });

    it('finds nothing in nothing', () => {
        expect(listDocuments([], FORMATS)).toEqual([]);
    });

    it('gathers a root with thousands of files under it', () => {
        const paths = Array.from({ length: 5000 }, (_, at) => `big/deep/er/${String(at)}.bru`);

        const [only, ...rest] = listDocuments(inFolder('big/bruno.json', ...paths), FORMATS);

        expect([only?.name, only?.files.length, rest.length]).toEqual(['big', 5001, 0]);
    });
});
