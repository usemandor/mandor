import { describe, expect, it } from 'vitest';

import { connectionAsWrittenSchema } from '../../src/connection/connection-schema.js';
import { connectionUrlSchema, URL_UNREADABLE, urlMatchesTransport } from '../../src/index.js';

describe('connectionUrlSchema', () => {
    it.each(['ws://localhost:8080', 'wss://example.com/socket', 'https://example.com'])(
        'accepts %s',
        (url) => {
            expect(connectionUrlSchema.safeParse(url).success).toBe(true);
        },
    );

    it.each([
        'ws://{{host}}:{{port}}',
        'wss://{{host}}/socket',
        'https://{{base_url}}/session',
        'ws://{{ho',
        '{{protocol}}://{{base_url}}:{{port}}',
        '{{base_url}}/socket',
    ])('accepts the template %s before it resolves', (url) => {
        expect(connectionUrlSchema.safeParse(url).success).toBe(true);
    });

    /** The scheme a variable carries is only known once it resolves: the dial judges it then. */
    it('leaves the scheme a variable carries to the dial, for either transport', () => {
        expect(urlMatchesTransport('websocket', '{{protocol}}://{{host}}')).toBe(true);
        expect(urlMatchesTransport('socketio', '{{base_url}}/chat')).toBe(true);
    });

    /** A connection is born with its address bar empty; the dial is what refuses it. */
    it('accepts the empty url a new connection is born with', () => {
        expect(connectionUrlSchema.safeParse('').success).toBe(true);
        expect(urlMatchesTransport('websocket', '')).toBe(false);
    });

    it.each(['ftp://example.com', 'example.com/socket', 'ws://', '{{ho://example.com'])(
        'rejects %s',
        (url) => {
            expect(connectionUrlSchema.safeParse(url).success).toBe(false);
        },
    );

    /** The open tells a url that does not read apart from one whose scheme is missing. */
    it('says a url that does not read as one, and nothing else, does not read', () => {
        const unreadable = connectionUrlSchema.safeParse('ws://').error?.issues ?? [];
        const schemeless = connectionUrlSchema.safeParse('example.com/socket').error?.issues ?? [];

        expect(unreadable.map(({ message }) => message)).toEqual([URL_UNREADABLE]);
        expect(schemeless).toHaveLength(1);
        expect(schemeless[0]?.message).not.toBe(URL_UNREADABLE);
    });
});

describe('urlMatchesTransport', () => {
    it('holds a websocket url against the websocket transport', () => {
        expect(urlMatchesTransport('websocket', 'ws://localhost:8080')).toBe(true);
        expect(urlMatchesTransport('websocket', 'wss://example.com')).toBe(true);
    });

    it('holds an http url against the socket.io transport', () => {
        expect(urlMatchesTransport('socketio', 'http://localhost:3000')).toBe(true);
        expect(urlMatchesTransport('socketio', 'https://example.com')).toBe(true);
    });

    it('refuses the scheme of the other family', () => {
        expect(urlMatchesTransport('websocket', 'http://localhost:3000')).toBe(false);
        expect(urlMatchesTransport('socketio', 'ws://localhost:8080')).toBe(false);
    });
});

describe('the url of a connection against its transport (connectionAsWrittenSchema)', () => {
    it('refuses a scheme its transport does not dial, and names the ones it does', () => {
        const read = connectionAsWrittenSchema.safeParse({
            id: 'chat',
            name: 'Chat',
            transport: 'websocket',
            url: 'https://chat.test',
            headers: [],
            environmentId: null,
        });

        expect(read.error?.issues).toEqual([
            expect.objectContaining({
                path: ['url'],
                message:
                    'The scheme of the url is not one its transport dials: websocket and graphql dial ws: or wss:, socket.io and server-sent events dial http: or https:, mqtt dials mqtt:, mqtts:, ws: or wss:, and stomp dials stomp:, stomps:, ws: or wss:',
            }),
        ]);
    });
});
