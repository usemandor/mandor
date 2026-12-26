import type { CollectionItemFields } from '@mandor/schema';
import { beforeEach, describe, expect, it } from 'vitest';

import { operationComposerStore } from '../../../src/renderer/operation-composer/operation-composer-store.js';
import { placeOperation } from '../../../src/renderer/operation-composer/place-operation.js';

const TICK = { name: 'Tick', resource: 'mandor://local/events/item/tick' };
const BLOCK = { query: 'subscription { tick }', variables: '{ "every": 1 }' };

function held() {
    return operationComposerStore.getState().byConnection['alpha'];
}

beforeEach(() => {
    operationComposerStore.getState().reset();
});

describe('mounting on a connection the operation read from a file (place-operation)', () => {
    it('puts it as the file has it, with nothing left to save', () => {
        placeOperation('alpha', TICK, { graphql: BLOCK, kind: 'operation', name: 'tick' });

        expect(held()).toMatchObject({ ...TICK, dirty: false, graphql: BLOCK });
    });

    it.each<[string, CollectionItemFields | null]>([
        ['could not be read', null],
        ['holds something else', { kind: 'message', name: 'tick', payload: 'hola' }],
    ])('opens empty under its name when the file %s', (_, fields) => {
        placeOperation('alpha', TICK, fields);

        expect(held()).toMatchObject({ ...TICK, graphql: { query: '', variables: '' } });
    });
});
