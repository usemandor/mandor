import { describe, expect, it } from 'vitest';

import {
    admittedBy,
    composedKindOf,
    serves,
} from '../../../src/renderer/composer/composed-kind.js';

describe('what each transport takes from the collection', () => {
    it('gives GraphQL the operations and the other transports the messages', () => {
        expect(composedKindOf('graphql')).toBe('operation');
        expect(composedKindOf('websocket')).toBe('message');
        expect(composedKindOf('socketio')).toBe('message');
    });

    it('says which transports serve each kind, and only those serve it', () => {
        expect(admittedBy('message')).toEqual(['websocket', 'socketio']);
        expect(admittedBy('operation')).toEqual(['graphql']);
        expect(serves('socketio', 'message')).toBe(true);
        expect(serves('graphql', 'message')).toBe(false);
        expect(serves('websocket', 'operation')).toBe(false);
    });
});
