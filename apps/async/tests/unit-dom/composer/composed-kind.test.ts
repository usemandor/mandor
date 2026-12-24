import { describe, expect, it } from 'vitest';

import { composedKindOf } from '../../../src/renderer/composer/composed-kind.js';

describe('what each transport takes from the collection', () => {
    it('gives GraphQL the operations and the other transports the messages', () => {
        expect(composedKindOf('graphql')).toBe('operation');
        expect(composedKindOf('websocket')).toBe('message');
        expect(composedKindOf('socketio')).toBe('message');
    });
});
