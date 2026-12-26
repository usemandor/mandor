import { describe, expect, it } from 'vitest';

import { claimRoute, slugFor, type TakenRoutes } from '../../src/import/claim-route.js';
import { timeBudget } from '../../../../tools/workspace/coverage-clock.mjs';

describe('slugFor', () => {
    it('is the name as an id, free of the ones taken', () => {
        expect(slugFor('Lista de Mascotas', [], 'request')).toBe('lista-de-mascotas');
        expect(slugFor('Lista', ['lista'], 'request')).toBe('lista-2');
        expect(slugFor('日本', [], 'request')).toBe('日本');
    });

    it('takes the word of its kind when the name cannot make an id', () => {
        expect(slugFor('★ ☆', [], 'request')).toBe('request');
        expect(slugFor('???', ['request'], 'request')).toBe('request-2');
    });
});

describe('claimRoute', () => {
    it('gives each child of a directory an id of its own, siblings sharing the directory', () => {
        const taken: TakenRoutes = new Map();

        expect(claimRoute(taken, 'tienda', 'Lista', 'request')).toBe('tienda/lista');
        expect(claimRoute(taken, 'tienda', 'Lista', 'request')).toBe('tienda/lista-2');
        expect(claimRoute(taken, 'tienda/lista', 'Hijo', 'request')).toBe('tienda/lista/hijo');
    });

    /** An item of one of these ids would be written over the file its directory keeps. */
    it.each(['Collection', 'Collections', 'Folder'])(
        'leaves %s to the directory itself',
        (name) => {
            expect(claimRoute(new Map(), 'tienda', name, 'request')).toBe(
                `tienda/${name.toLowerCase()}-2`,
            );
        },
    );

    it('keeps the id alone when the parent is the root', () => {
        const taken: TakenRoutes = new Map();

        expect(claimRoute(taken, '', 'Tienda', 'collection')).toBe('tienda');
        expect(claimRoute(taken, '', 'Tienda', 'collection')).toBe('tienda-2');
    });

    /** A folder of thousands of requests reads within the clock of the import, alike or not. */
    it('claims twenty thousand ids of one directory at once', () => {
        const taken: TakenRoutes = new Map();
        const started = performance.now();
        let alike = '';

        for (let index = 0; index < 10_000; index += 1) {
            claimRoute(taken, 'tienda', `Pedido ${String(index)}`, 'request');
            alike = claimRoute(taken, 'tienda', 'Lista', 'request');
        }

        expect(alike).toBe('tienda/lista-10000');
        expect(taken.get('tienda')?.size).toBe(20_003);
        expect(performance.now() - started).toBeLessThan(timeBudget(3_000));
    });
});
