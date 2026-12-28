import { describe, expect, it } from 'vitest';

import { messageFieldsBody } from '../../src/message/message-fields-body.js';

describe('messageFieldsBody', () => {
    it('names every shared key, with nothing behind the ones left empty', () => {
        const body = messageFieldsBody({
            name: 'Hello',
            payload: '',
            payloadType: 'json',
            schema: '',
        });

        expect(Object.keys(body)).toEqual([
            'payload',
            'payloadType',
            'binaryEncoding',
            'schema',
            'description',
        ]);
        expect(body['payload']).toBeUndefined();
        expect(body['schema']).toBeUndefined();
    });
});
