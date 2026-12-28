import type { ImportPlan } from '../../src/plan/import-plan.js';
import { describe, expect, it } from 'vitest';

import { scriptsBrought } from '../../src/plan/scripts-brought.js';

type Entry = ImportPlan['entries'][number];

const BOTH = { onBeforeRequest: { source: 'pm.a();' }, onResponse: { source: 'pm.b();' } };

/** An entry whose resource brings `scripts`, marked or not. */
function bringing(route: string, scripts?: unknown, selected = true): Entry {
    return {
        class: 'add',
        place: 'item',
        route,
        name: route,
        resource: {
            place: 'item',
            itemKind: 'request',
            route,
            name: route,
            fields: scripts === undefined ? {} : { scripts },
            origin: { kind: 'postman', sourceId: 'abc' },
            degradations: [],
        },
        selected,
    };
}

describe('the scripts an import brings from another app (scripts-brought)', () => {
    it('adds up the moments every marked entry brings, folders and items alike', () => {
        const entries: Entry[] = [
            bringing('pedidos/crear', BOTH),
            {
                ...bringing('pedidos', { onResponse: { source: 'x', enabled: false } }),
                place: 'folder',
            },
            bringing('pedidos/ver'),
        ];

        expect(scriptsBrought(entries)).toBe(3);
    });

    it('leaves out the entries not marked and the ones that write nothing', () => {
        const entries: Entry[] = [
            bringing('pedidos/crear', BOTH, false),
            { ...bringing('pedidos/borrar', BOTH), resource: null },
        ];

        expect(scriptsBrought(entries)).toBe(0);
    });

    it('leaves out what a bundle of Mandor brings: those scripts are no other app’s', () => {
        const entry = bringing('pedidos/crear', BOTH);
        const resource = entry.resource;
        const origin = { kind: 'mandor' as const, sourceId: 'm' };

        expect(
            resource === null
                ? null
                : scriptsBrought([{ ...entry, resource: { ...resource, origin } }]),
        ).toBe(0);
    });

    it.each([['texto'], [null], [{ onResponse: 'texto' }]])(
        'counts nothing for scripts that are %j',
        (scripts) => {
            expect(scriptsBrought([bringing('pedidos/crear', scripts)])).toBe(0);
        },
    );
});
