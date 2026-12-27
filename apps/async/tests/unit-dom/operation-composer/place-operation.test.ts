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

    it('keeps what it has when the file holds something else', () => {
        placeOperation('alpha', TICK, { graphql: BLOCK, kind: 'operation', name: 'tick' });

        const before = held();
        const placed = placeOperation('alpha', TICK, {
            kind: 'message',
            name: 'tick',
            payload: 'hola',
        });

        expect(placed).toBe(false);
        expect(held()).toBe(before);
    });
});
