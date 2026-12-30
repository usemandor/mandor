import { sectionKey, selectSection, shellStore, useArrival } from '@mandor/shell';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { arriveAt } from '../../src/lib/arrive-at.js';
import { openModel } from '../../src/lib/open-model.js';
import { modelNode, openWorkspace, resourceOf } from '../support/model-tree.js';

const ORDER = resourceOf('Order');

beforeEach(() => {
    openWorkspace([modelNode('Order')]);
    openModel('Order', { workspaceId: 'events' });
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('arriving at the call of a model', () => {
    it('turns every strip on the way and asks for the place, row and field included', () => {
        arriveAt(ORDER, 'Line', {
            after: 'items',
            part: 'script',
            row: 'onResponse',
            strips: { scripts: 'onResponse', sheet: 'schema' },
        });

        const { result } = renderHook(() => useArrival(ORDER, 'script'));

        expect(selectSection(shellStore.getState(), sectionKey(ORDER, 'scripts'))).toBe(
            'onResponse',
        );
        expect(selectSection(shellStore.getState(), sectionKey(ORDER, 'sheet'))).toBe('schema');
        expect(result.current).toEqual({
            after: 'items',
            name: 'Line',
            part: 'script',
            resource: ORDER,
            row: 'onResponse',
        });
    });
});
