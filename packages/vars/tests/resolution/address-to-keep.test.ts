import { describe, expect, it } from 'vitest';

import { addressToKeep } from '../../src/index.js';

describe('the address a connection keeps of what was typed', () => {
    it.each([
        ['websocket', 'localhost:8080/feed', 'ws://localhost:8080/feed'],
        ['graphql', 'api.test/graphql', 'ws://api.test/graphql'],
        ['socketio', 'localhost:3000', 'http://localhost:3000'],
        ['sse', '//api.test/events', 'http://api.test/events'],
        ['mqtt', ' localhost:1883 ', 'mqtt://localhost:1883'],
        ['mqtt', 'MQTTS://Broker.test', 'mqtts://Broker.test'],
        ['stomp', 'localhost:61613', 'stomp://localhost:61613'],
        ['grpc', 'localhost:50051', 'grpc://localhost:50051'],
        ['grpc', 'api.test:{{port}}', 'grpc://api.test:{{port}}'],
    ] as const)('gives a %s address with no scheme its own: %s', (transport, typed, kept) => {
        expect(addressToKeep(typed, transport)).toBe(kept);
    });

    it.each([
        ['mqtt', ''],
        ['mqtt', 'mqtts://broker.test'],
        ['grpc', '{{host}}:50051'],
        ['grpc', 'https://api.test'],
        ['grpc', 'HTTPS://api.test'],
        ['websocket', '/feed'],
        ['websocket', 'a b'],
    ] as const)('leaves a %s address as it was typed: "%s"', (transport, typed) => {
        expect(addressToKeep(typed, transport)).toBe(typed);
    });
});
