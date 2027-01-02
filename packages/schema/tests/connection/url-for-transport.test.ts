import { describe, expect, it } from 'vitest';

import { urlForTransport } from '../../src/index.js';

describe('urlForTransport', () => {
    it('turns a websocket scheme into http when the transport is socket.io', () => {
        expect(urlForTransport('ws://localhost:3000', 'socketio')).toBe('http://localhost:3000');
        expect(urlForTransport('wss://example.com/socket', 'socketio')).toBe(
            'https://example.com/socket',
        );
    });

    it('turns an http scheme into ws when the transport is websocket', () => {
        expect(urlForTransport('http://localhost:3000', 'websocket')).toBe('ws://localhost:3000');
        expect(urlForTransport('https://example.com', 'websocket')).toBe('wss://example.com');
    });

    it('moves a url to ws for graphql as it does for a websocket, which is what it dials', () => {
        expect(urlForTransport('https://example.com/graphql', 'graphql')).toBe(
            'wss://example.com/graphql',
        );
        expect(urlForTransport('ws://localhost:4000/graphql', 'graphql')).toBe(
            'ws://localhost:4000/graphql',
        );
    });

    it('moves a url to http for an event stream, which is a request', () => {
        expect(urlForTransport('wss://example.com/events', 'sse')).toBe(
            'https://example.com/events',
        );
    });

    it('moves a url to grpc, plain or secure as it was', () => {
        expect(urlForTransport('http://api.test', 'grpc')).toBe('grpc://api.test');
        expect(urlForTransport('wss://api.test', 'grpc')).toBe('grpcs://api.test');
        expect(urlForTransport('grpcs://api.test', 'websocket')).toBe('wss://api.test');
        expect(urlForTransport('grpc://api.test', 'socketio')).toBe('http://api.test');
    });

    it('moves a web url to stomp for a broker, which is also dialed over a websocket', () => {
        expect(urlForTransport('http://broker.test', 'stomp')).toBe('stomp://broker.test');
        expect(urlForTransport('mqtts://broker.test', 'stomp')).toBe('stomps://broker.test');
        expect(urlForTransport('wss://broker.test/ws', 'stomp')).toBe('wss://broker.test/ws');
        expect(urlForTransport('stomps://broker.test', 'websocket')).toBe('wss://broker.test');
        expect(urlForTransport('stomp://broker.test', 'socketio')).toBe('http://broker.test');
    });

    it('moves a web url to mqtt for a broker, which is also dialed over a websocket', () => {
        expect(urlForTransport('http://broker.test', 'mqtt')).toBe('mqtt://broker.test');
        expect(urlForTransport('https://broker.test', 'mqtt')).toBe('mqtts://broker.test');
        expect(urlForTransport('wss://broker.test/mqtt', 'mqtt')).toBe('wss://broker.test/mqtt');
        expect(urlForTransport('mqtts://broker.test', 'websocket')).toBe('wss://broker.test');
        expect(urlForTransport('mqtt://broker.test', 'socketio')).toBe('http://broker.test');
    });

    it('leaves a url that already speaks the transport scheme alone', () => {
        expect(urlForTransport('ws://localhost:3000', 'websocket')).toBe('ws://localhost:3000');
        expect(urlForTransport('https://example.com', 'socketio')).toBe('https://example.com');
    });

    it('leaves a url without a known scheme alone', () => {
        expect(urlForTransport('example.com/socket', 'socketio')).toBe('example.com/socket');
    });
});
