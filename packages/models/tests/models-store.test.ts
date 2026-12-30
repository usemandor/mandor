import { beforeEach, describe, expect, it } from 'vitest';

import { modelsStore } from '../src/models-store.js';
import { initialModelsSlice } from '../src/models.slice.js';
import { modelNode, openWorkspace, resourceOf } from './support/model-tree.js';

const TEXT = { description: '', schema: '{}' };
const ORDER = resourceOf('Order');

beforeEach(() => {
    openWorkspace([modelNode('Order')]);
});

describe('the store of the models', () => {
    it('is born empty', () => {
        expect(initialModelsSlice()).toMatchObject({
            texts: {},
            reading: [],
            schemas: null,
            schemasOf: null,
            schemasFailed: false,
            stale: null,
        });
    });

    it('reads a text once, moves it with a rename and lets it go', () => {
        const store = modelsStore.getState();

        expect(store.beginRead(ORDER)).toBe(true);
        expect(store.beginRead(ORDER)).toBe(false);

        store.setText(ORDER, TEXT);
        store.endRead(ORDER);

        expect(store.beginRead(ORDER)).toBe(false);

        store.moveText(ORDER, resourceOf('Cash'));
        store.moveText(resourceOf('Nothing'), ORDER);

        expect(Object.keys(modelsStore.getState().texts)).toEqual([resourceOf('Cash')]);

        store.forgetText(resourceOf('Cash'));

        expect(modelsStore.getState().texts).toEqual({});
    });

    it('keeps the schemas of the one workspace it was asked for', () => {
        const store = modelsStore.getState();

        store.wantSchemas('events');
        store.setSchema('events', 'Order', '{}');
        store.landSchemas('other', { Order: '1' });

        expect(modelsStore.getState().schemas).toBeNull();

        store.landSchemas('events', { Order: '2' });
        store.setSchema('events', 'Money', '3');

        expect(modelsStore.getState().schemas).toEqual({ Order: '2', Money: '3' });

        store.forgetSchemas();

        expect(modelsStore.getState()).toMatchObject({ schemas: null, schemasOf: null });
    });
});
