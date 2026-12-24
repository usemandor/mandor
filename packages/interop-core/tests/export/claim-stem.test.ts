import { describe, expect, it } from 'vitest';

import { claimStem } from '../../src/export/claim-stem.js';

describe('claimStem', () => {
    it('names a file after what it holds, in lowercase, and takes the name', () => {
        const taken: string[] = [];

        expect(claimStem('Lista de Mascotas', taken, 'request')).toBe('lista-de-mascotas');
        expect(taken).toEqual(['lista-de-mascotas']);
    });

    it('numbers the names that differ only by case, since a disk may not tell them apart', () => {
        const taken: string[] = [];

        expect([
            claimStem('Lista', taken, 'request'),
            claimStem('LISTA', taken, 'request'),
            claimStem('lista', taken, 'request'),
        ]).toEqual(['lista', 'lista-2', 'lista-3']);
    });

    it('keeps away from the names already taken in its directory', () => {
        const taken = ['folder'];

        expect(claimStem('Folder', taken, 'request')).toBe('folder-2');
    });

    it('takes the word of its kind for a name no file can keep', () => {
        const taken: string[] = [];

        expect(claimStem('???', taken, 'request')).toBe('request');
        expect(claimStem('', taken, 'request')).toBe('request-2');
    });
});

describe('claimStem, the whole name on a disk', () => {
    const POSTMAN = '.postman_collection.json';

    function bytesOf(name: string): number {
        return new TextEncoder().encode(name).length;
    }

    it('fits the name, its number and its extension in 255 bytes', () => {
        const taken: string[] = [];
        const long = 'ñandú y pingüino '.repeat(40);
        const stems = [1, 2, 3].map(() => claimStem(long, taken, 'collection', POSTMAN));

        expect(stems.map((stem) => bytesOf(`${stem}${POSTMAN}`) <= 255)).toEqual([
            true,
            true,
            true,
        ]);
        expect(new Set(stems).size).toBe(3);
    });

    it('cuts a long name of another alphabet between letters', () => {
        const stem = claimStem('漢'.repeat(300), [], 'collection', '.yml');

        expect(stem).toBe('漢'.repeat(83));
    });

    it('never answers a device of Windows', () => {
        const taken: string[] = [];
        const stems = ['CON', 'con', 'Aux', 'nul', 'COM0', 'lpt9', 'PRN'].map((name) =>
            claimStem(name, taken, 'collection', '.yml'),
        );

        expect(stems.filter((stem) => /^(?:con|prn|aux|nul|com\d|lpt\d)$/u.test(stem))).toEqual([]);
        expect(new Set(stems).size).toBe(stems.length);
    });

    it('tells apart the names a disk that ignores case would take for one', () => {
        const taken: string[] = [];
        const stems = [claimStem('οσ', taken, 'x'), claimStem('ος', taken, 'x')];

        expect(new Set(stems.map((stem) => stem.toUpperCase())).size).toBe(2);
    });

    it('takes a name that stays in its directory for dots, slashes and symbols', () => {
        const taken: string[] = [];
        const stems = ['..', '.', 'a/b', 'a\\b', '🚀🚀'].map((name) =>
            claimStem(name, taken, 'collection'),
        );

        expect(stems).toEqual(['collection', 'collection-2', 'a-b', 'a-b-2', 'collection-3']);
    });

    it('numbers thousands of one name without repeating any', () => {
        const taken: string[] = [];

        for (let index = 0; index < 5000; index += 1) {
            claimStem('get', taken, 'request', '.yml');
        }

        expect(new Set(taken).size).toBe(5000);
        expect(taken.at(-1)).toBe('get-5000');
    });
});
