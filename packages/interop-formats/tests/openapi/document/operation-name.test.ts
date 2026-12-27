import { describe, expect, it } from 'vitest';

import {
    nameBeside,
    operationName,
    saysItsName,
} from '../../../src/openapi/document/operation-name.js';

const WHERE = { method: 'GET', path: '/pets' };

describe('what an operation is called', () => {
    it('prefers the summary, then the operation id, then the method and the path', () => {
        expect(
            operationName({ summary: 'List pets', operationId: 'listPets' }, WHERE, new Set()),
        ).toBe('List pets');
        expect(operationName({ operationId: 'listPets' }, WHERE, new Set())).toBe('listPets');
        expect(operationName({}, WHERE, new Set())).toBe('GET /pets');
    });

    it('moves on to the next candidate when the name is taken, and takes it', () => {
        const taken = new Set<string>();

        expect(operationName({ summary: 'Pets', operationId: 'a' }, WHERE, taken)).toBe('Pets');
        expect(operationName({ summary: 'Pets', operationId: 'b' }, WHERE, taken)).toBe('b');
        expect(operationName({ summary: 'Pets', operationId: 'b' }, WHERE, taken)).toBe(
            'GET /pets',
        );
        expect(taken).toEqual(new Set(['Pets', 'b', 'GET /pets']));
    });
});

describe('the name written beside an operation', () => {
    const own = (name: string) => ({ name, isShared: false });

    it('is none when the import calls the operation so without being told', () => {
        expect(nameBeside(own('Pets'), { summary: 'Pets' }, WHERE)).toEqual({});
        expect(nameBeside(own('listPets'), { operationId: 'listPets' }, WHERE)).toEqual({});
        expect(nameBeside(own('GET /pets'), { operationId: 'getPets' }, WHERE)).toEqual({});
    });

    it('is the name of the item when the operation says another, or several items bear it', () => {
        expect(nameBeside(own('Pets'), { summary: 'Every pet' }, WHERE)).toEqual({
            'x-mandor-name': 'Pets',
        });
        expect(nameBeside({ name: 'Pets', isShared: true }, { summary: 'Pets' }, WHERE)).toEqual({
            'x-mandor-name': 'Pets',
        });
    });
});

describe('an operation that says its name beside it', () => {
    it('is told apart by a number when the name is taken, never by another of its words', () => {
        const said = { 'x-mandor-name': 'Pets', summary: 'Every pet' };
        const taken = new Set<string>();

        expect(saysItsName(said)).toBe(true);
        expect(saysItsName({ summary: 'Every pet' })).toBe(false);
        expect(operationName(said, WHERE, taken)).toBe('Pets');
        expect(operationName(said, WHERE, taken)).toBe('Pets (2)');
    });
});
