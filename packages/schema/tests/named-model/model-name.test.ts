import { describe, expect, it } from 'vitest';

import {
    assertModelName,
    isModelName,
    modelFileName,
    modelNameOfFile,
} from '../../src/named-model/model-name.js';

describe('the name of a model', () => {
    it.each(['Pedido', 'pedido-v2', 'com.acme.Order_1', '_x', '404'])('takes %s', (name) => {
        expect(isModelName(name)).toBe(true);
    });

    it.each(['', 'Mi pedido', 'año', 'a/b', 'a#b', '.oculto', '..', 'nul', 'COM1.v2'])(
        'refuses %j',
        (name) => {
            expect(isModelName(name)).toBe(false);
        },
    );

    it('refuses a name its file cannot take whole', () => {
        expect(isModelName('a'.repeat(250))).toBe(false);
        expect(() => {
            assertModelName('a b');
        }).toThrow('a b');
    });

    it('goes to a file and back', () => {
        expect(modelFileName('Pedido')).toBe('Pedido.model.yaml');
        expect(modelNameOfFile('Pedido.model.yaml')).toBe('Pedido');
    });

    it.each(['folder.yaml', 'models.yaml', 'Pedido.yaml', '.model.yaml', 'a b.model.yaml'])(
        'reads no model in the file %s',
        (file) => {
            expect(modelNameOfFile(file)).toBeUndefined();
        },
    );
});
