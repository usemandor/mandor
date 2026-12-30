import { describe, expect, it } from 'vitest';

import { componentName } from '../../src/id/component-name.js';

describe('the name a component is written with', () => {
    it('takes the letters without their accents', () => {
        expect(componentName('Sin sesión')).toBe('Sin_sesion');
        expect(componentName('Año')).toBe('Ano');
    });

    it('writes each run of other characters as one mark, and none at the ends', () => {
        expect(componentName('Línea de pedido / v2.1')).toBe('Linea_de_pedido_v2.1');
        expect(componentName('(borrador) pedido')).toBe('borrador_pedido');
    });

    it('keeps the marks a name may hold, its own underscores included', () => {
        expect(componentName('_links.v-2__')).toBe('_links.v-2__');
    });

    it('names what says nothing a component can hold', () => {
        expect(componentName('¿?')).toBe('Schema');
        expect(componentName('¿?', 'Response')).toBe('Response');
    });
});
