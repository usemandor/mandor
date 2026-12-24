import { describe, expect, it } from 'vitest';

import { collectionItemEnvelopeSchema } from '../../src/collection/collection-item-envelope-schema.js';
import { SOCKETIO_MESSAGE_ITEM_KIND } from '../../src/message/socketio-message-item-kind.js';

describe('SOCKETIO_MESSAGE_ITEM_KIND', () => {
    it('is a kind the envelope of the collection accepts', () => {
        const envelope = { kind: SOCKETIO_MESSAGE_ITEM_KIND, name: 'Hello' };

        expect(SOCKETIO_MESSAGE_ITEM_KIND).toBe('socketio');
        expect(collectionItemEnvelopeSchema.safeParse(envelope).success).toBe(true);
    });
});
