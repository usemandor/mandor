import { describe, expect, it } from 'vitest';

import { itemKindOfOperation } from '../../../src/asyncapi/import/item-kind-of-operation.js';

describe('the kind of message an operation becomes', () => {
    it('is the one its transport sends', () => {
        expect(itemKindOfOperation({ transport: 'socketio' })).toBe('socketio');
        expect(itemKindOfOperation({ transport: 'websocket' })).toBe('message');
    });

    it('is a WebSocket one when nothing says how it travels', () => {
        expect(itemKindOfOperation({})).toBe('message');
    });
});
