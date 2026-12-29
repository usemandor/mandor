import { exampleResource } from '@mandor/collections';
import { leavesOf } from '@mandor/ipc';
import type { ExampleUse } from '@mandor/models';
import { originName, selectOpenResources, shellStore } from '@mandor/shell';
import { afterEach, describe, expect, it } from 'vitest';

import { openUsedExample } from '../../../../../src/renderer/features/requests/lib/open-used-example.js';

function useOf(over: Partial<ExampleUse> = {}): ExampleUse {
    return {
        aside: false,
        example: 'Creado',
        path: 'pedidos/crear',
        section: undefined,
        workspaceId: 'events',
        ...over,
    };
}

afterEach(() => {
    shellStore.getState().reset();
});

describe('opening the example that uses a model', () => {
    it('opens its tab on the section of the call and answers its resource', () => {
        const resource = openUsedExample(useOf({ section: 'headers' }));

        expect(resource).toBe(exampleResource(originName(), 'events', 'pedidos/crear', 'Creado'));
        expect(selectOpenResources(shellStore.getState())).toEqual([resource]);
        expect(shellStore.getState().sections[resource]).toBe('headers');
    });

    it('opens it beside when asked', () => {
        openUsedExample(useOf());
        openUsedExample(useOf({ aside: true, example: 'Denegado' }));

        expect(leavesOf(shellStore.getState().grid)).toHaveLength(2);
    });
});
