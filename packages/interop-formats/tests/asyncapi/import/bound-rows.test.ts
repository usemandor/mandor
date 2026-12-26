import type { InteropChannel, InteropServer } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { boundRowsOf } from '../../../src/asyncapi/import/bound-rows.js';
import { BESIDE_SCHEMA } from '../../../src/asyncapi/import/connection-beside-schema.js';

const SERVER: InteropServer = {
    name: 'live',
    url: 'wss://a.test',
    protocol: 'wss',
    variables: {},
    security: [],
    extras: {},
};

function channel(headers: unknown, servers?: string[]): InteropChannel {
    return {
        name: 'say',
        address: 'say',
        ...(servers === undefined ? {} : { servers }),
        extras: { bindings: { ws: { headers } } },
    };
}

describe('the rows a ws binding says a server sends', () => {
    it('come from a channel offered on that server', () => {
        const schema = { properties: { page: { default: 2 } }, required: ['page'] };

        expect(boundRowsOf(SERVER, [channel(schema, ['other']), channel(schema)])).toEqual({
            headers: [{ key: 'page', value: '2', enabled: true, required: true }],
        });
        expect(boundRowsOf(SERVER, [channel(schema, ['other'])])).toEqual({});
    });

    it('are none when the binding holds no object of properties', () => {
        expect(boundRowsOf(SERVER, [channel('text')])).toEqual({});
        expect(boundRowsOf(SERVER, [{ name: 'say', address: 'say', extras: {} }])).toEqual({});
    });
});

describe('what a document says beside a server', () => {
    it('never turns a certificate check off', () => {
        const said = BESIDE_SCHEMA.parse({
            name: 'Live',
            url: 'wss://a.test',
            websocket: { verifyCertificate: false, maximumMessageSizeKiB: 64 },
        });

        expect(said.websocket).toEqual({ maximumMessageSizeKiB: 64 });
    });

    it('says nothing when its shape is not one Mandor writes', () => {
        expect(BESIDE_SCHEMA.safeParse({ name: '', url: 'wss://a.test' }).success).toBe(false);
    });
});
