import { describe, expect, it } from 'vitest';

import { addressBeside } from '../../../src/asyncapi/document/address-beside.js';

describe('the address the parts of a server do not say', () => {
    it('is none when the protocol says how it is dialed', () => {
        const place = { host: 'a.test', pathname: '/live' };

        expect(addressBeside({ ...place, scheme: 'wss' }, 'wss')).toBeUndefined();
        expect(addressBeside(place, 'ws')).toBeUndefined();
        expect(addressBeside({ ...place, scheme: 'https' }, 'socket.io')).toBeUndefined();
        expect(addressBeside({ host: '', pathname: '' }, 'socket.io')).toBeUndefined();
    });

    it('is the whole one of a Socket.IO over plain http, typed or by default', () => {
        const place = { host: 'localhost:3000', pathname: '/chat' };

        expect(addressBeside({ ...place, scheme: 'http' }, 'socket.io')).toBe(
            'http://localhost:3000/chat',
        );
        expect(addressBeside(place, 'socket.io')).toBe('http://localhost:3000/chat');
    });

    it('is the one with its variable when the scheme is in it', () => {
        expect(addressBeside({ host: '{baseUrl}', pathname: '/ws' }, 'ws')).toBe('{baseUrl}/ws');
        expect(addressBeside({ host: '{baseUrl}', pathname: '' }, 'socket.io')).toBe('{baseUrl}');
        expect(addressBeside({ scheme: '{scheme}', host: 'a.test', pathname: '' }, 'ws')).toBe(
            '{scheme}://a.test',
        );
        expect(
            addressBeside({ scheme: 'wss', host: '{host}', pathname: '' }, 'wss'),
        ).toBeUndefined();
    });
});
