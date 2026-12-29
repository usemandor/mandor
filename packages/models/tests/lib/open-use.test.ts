import {
    sectionKey,
    selectOpenResources,
    selectSection,
    shellStore,
    useArrival,
    type Arrival,
    type ArrivalPart,
} from '@mandor/shell';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openModel } from '../../src/lib/open-model.js';
import { openUse } from '../../src/lib/open-use.js';
import { READING_STRIP } from '../../src/lib/reading-strip.js';
import { modelNode, openWorkspace, resourceOf } from '../support/model-tree.js';

const ORDER = resourceOf('Order');

function open(): readonly string[] {
    return selectOpenResources(shellStore.getState());
}

beforeEach(() => {
    openWorkspace([modelNode('Order')]);
});

describe('opening what uses a model', () => {
    const actions = {
        onOpenConnection: vi.fn(() => 'connection:c1'),
        onOpenExample: vi.fn(() => 'example:a'),
        onOpenFolder: vi.fn(() => 'folder:b'),
        onOpenItem: vi.fn(() => 'item:a'),
    };
    const opening = { actions, aside: false, workspaceId: 'events' };
    const ITEM = { kind: 'item', path: 'a', itemKind: 'http' } as const;

    /** What the part of a resource was asked to be taken to. */
    function asked(resource: string, part: ArrivalPart): Arrival | null {
        const { result, unmount } = renderHook(() => useArrival(resource, part));
        const found = result.current;

        unmount();

        return found;
    }

    afterEach(() => {
        cleanup();
        shellStore.getState().reset();
    });

    it('asks the app for what is not a model, and opens a model itself', () => {
        const model = 'Order';

        openUse(
            { kind: 'folder', path: 'b' },
            { model, spot: { section: 'scripts', part: 'script' } },
            opening,
        );
        openUse(ITEM, { model, spot: { section: 'body', part: 'fields' } }, opening);
        openUse({ kind: 'connection', id: 'c1' }, { model, spot: undefined }, opening);
        openUse({ kind: 'model', name: 'Order' }, { model, spot: undefined }, opening);

        expect(actions.onOpenItem).toHaveBeenCalledWith({
            workspaceId: 'events',
            path: 'a',
            itemKind: 'http',
            section: 'body',
            aside: false,
        });
        expect(actions.onOpenFolder).toHaveBeenCalledWith({
            workspaceId: 'events',
            path: 'b',
            section: 'scripts',
            aside: false,
        });
        expect(actions.onOpenConnection).toHaveBeenCalledWith({
            workspaceId: 'events',
            id: 'c1',
            section: undefined,
            aside: false,
        });
        expect(open()).toEqual([ORDER]);
        expect(READING_STRIP).toBe('read');
    });

    it('turns the strips of what it opened and asks to be taken to the place', () => {
        openModel('Order', { workspaceId: 'events' });
        openUse(
            { kind: 'model', name: 'Order' },
            {
                model: 'Line',
                spot: { part: 'schema', after: 'next', strips: { sheet: 'schema' } },
            },
            opening,
        );

        expect(asked(ORDER, 'schema')).toEqual({
            resource: ORDER,
            part: 'schema',
            name: 'Line',
            row: undefined,
            after: 'next',
        });
        expect(selectSection(shellStore.getState(), sectionKey(ORDER, 'sheet'))).toBe('schema');
    });

    it('opens an example for a place written in one, and the request where there are none', () => {
        const spot = { part: 'response-schema', example: 'Created' } as const;

        openUse(ITEM, { model: 'Order', spot }, opening);

        expect(actions.onOpenExample).toHaveBeenLastCalledWith({
            workspaceId: 'events',
            path: 'a',
            example: 'Created',
            section: undefined,
            aside: false,
        });
        expect(asked('example:a', 'response-schema')).toMatchObject({ name: 'Order' });

        openUse(
            ITEM,
            { model: 'Order', spot },
            { ...opening, actions: { ...actions, onOpenExample: undefined } },
        );

        expect(asked('item:a', 'response-schema')).toMatchObject({ name: 'Order' });
    });
});
