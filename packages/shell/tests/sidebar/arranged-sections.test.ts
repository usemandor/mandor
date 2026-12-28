import { describe, expect, it } from 'vitest';

import { arrangedSections, movedSection } from '../../src/sidebar/arranged-sections.js';

const DOCS = { id: 'docs', order: 10 };
const COLLECTIONS = { id: 'collections', order: 20 };
const MODELS = { id: 'models', order: 25 };
const SHIPPED = [MODELS, DOCS, COLLECTIONS];

function ids(saved?: string[]): string[] {
    return arrangedSections(SHIPPED, saved).map((section) => section.id);
}

describe('the order of the sections', () => {
    it('is the one they ship with until the person moves one', () => {
        expect(ids()).toEqual(['docs', 'collections', 'models']);
    });

    it('is the one the person left', () => {
        expect(ids(['models', 'docs', 'collections'])).toEqual(['models', 'docs', 'collections']);
    });

    it('puts a section the saved order does not name where it ships', () => {
        expect(ids(['models', 'docs'])).toEqual(['models', 'docs', 'collections']);
        expect(ids(['collections', 'models'])).toEqual(['docs', 'collections', 'models']);
    });

    it('passes over names nobody registers and names written twice', () => {
        expect(ids(['gone', 'models', 'models', 'docs', 'collections'])).toEqual([
            'models',
            'docs',
            'collections',
        ]);
    });
});

describe('moving a section', () => {
    it('stands it at the place asked, and stops at the ends', () => {
        expect(movedSection(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b']);
        expect(movedSection(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
        expect(movedSection(['a', 'b', 'c'], 'a', 9)).toEqual(['b', 'c', 'a']);
    });
});
