import type { ImportPlan, ImportResource } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { scriptsReport } from '../../../src/import/scripts-report.js';

function entry(name: string, scripts: unknown, selected = true): ImportPlan['entries'][number] {
    const resource: ImportResource = {
        place: 'item',
        itemKind: 'request',
        route: name,
        name,
        fields: { scripts },
        origin: { kind: 'postman', sourceId: 's' },
        degradations: [],
    };

    return { class: 'add', place: 'item', route: name, name, resource, selected };
}

const FOREIGN = entry('Get order', {
    onBeforeRequest: { source: "pm.environment.set('a', 1);" },
    onResponse: { source: "pm.environment.set('b', 2); pm.visualizer.set('');" },
});

describe('what an import says of the scripts of another app', () => {
    it('counts them and names, once each, what every entry uses of that app', () => {
        const own = entry('Own', { onResponse: { source: "mandor.variables.set('a', 1);" } });

        expect(scriptsReport([FOREIGN, own], false)).toEqual({
            brought: 3,
            converted: false,
            foreign: [{ name: 'Get order', uses: ['pm.environment.set', 'pm.visualizer.set'] }],
        });
    });

    it('says a script it could not read was left as it came, once converting was asked', () => {
        const broken = entry('Broken', { onResponse: { source: 'pm.test(' } });

        expect(scriptsReport([broken], true)?.foreign).toEqual([
            { name: 'Broken', uses: ['does not parse'] },
        ]);
        expect(scriptsReport([broken], false)?.foreign).toEqual([]);
    });

    it('says nothing when no script of another app goes in', () => {
        expect(scriptsReport([entry('Left', FOREIGN, false)], false)).toBeUndefined();
    });
});
