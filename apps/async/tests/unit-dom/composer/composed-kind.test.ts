import { describe, expect, it } from 'vitest';

import {
    admittedBy,
    composedKindOf,
    messageKindNamed,
    messageKindOf,
    serves,
} from '../../../src/renderer/composer/composed-kind.js';

describe('what each transport takes from the collection', () => {
    it.each([
        ['websocket', 'message', 'message'],
        ['socketio', 'socketio', 'socketio'],
        ['graphql', 'operation', undefined],
    ] as const)('gives %s the items of kind %s', (transport, kind, message) => {
        expect(composedKindOf(transport)).toBe(kind);
        expect(messageKindOf(transport)).toBe(message);
        expect(admittedBy(kind)).toEqual([transport]);
    });

    it('keeps each kind off the transports that cannot send it', () => {
        expect(serves('socketio', 'message')).toBe(false);
        expect(serves('websocket', 'socketio')).toBe(false);
        expect(serves('graphql', 'message')).toBe(false);
        expect(serves('websocket', 'operation')).toBe(false);
    });

    it('reads a message out of the kind of an item, and nothing out of the others', () => {
        expect(messageKindNamed('socketio')).toBe('socketio');
        expect(messageKindNamed('message')).toBe('message');
        expect(messageKindNamed('operation')).toBeUndefined();
        expect(messageKindNamed('request')).toBeUndefined();
    });
});
