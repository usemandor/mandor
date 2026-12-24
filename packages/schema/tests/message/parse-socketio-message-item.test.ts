import { describe, expect, it } from 'vitest';

import { FormatError, parseCollectionItem } from '../../src/index.js';
import { parseSocketIoMessageItem } from '../../src/message/parse-socketio-message-item.js';

const item = parseCollectionItem({
    kind: 'socketio',
    name: 'Join the room',
    event: 'room:join',
    payload: '{}',
    payloadType: 'json',
});

describe('parseSocketIoMessageItem', () => {
    it('reads the keys of the kind that sit beside the envelope', () => {
        expect(parseSocketIoMessageItem(item)).toEqual({
            name: 'Join the room',
            event: 'room:join',
            payload: '{}',
            payloadType: 'json',
            schema: '',
        });
    });

    it('rejects an event that is written but blank', () => {
        const blank = parseCollectionItem({ ...item, event: '   ' });

        expect(() => parseSocketIoMessageItem(blank)).toThrow(FormatError);
    });
});
