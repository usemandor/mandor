import { afterEach, describe, expect, it } from 'vitest';

import { targetsFor } from '../../../src/renderer/outbound/targets-for.js';
import type { OutboundPort, OutboundTarget } from '../../../src/renderer/outbound/outbound-port.js';
import { registerOutboundPort } from '../../../src/renderer/outbound/outbound-registry.js';

function target(id: string, transport: OutboundTarget['transport']): OutboundTarget {
    return { environmentId: null, id, live: true, name: id, transport, url: 'ws://host' };
}

function portOf(targets: OutboundTarget[]): OutboundPort {
    return {
        createTarget: () => Promise.resolve(null),
        open: () => undefined,
        send: () => Promise.resolve(),
        startOperation: () => Promise.resolve(true),
        subscribe: () => () => undefined,
        targets: () => targets,
    };
}

let release: () => void = () => undefined;

afterEach(() => {
    release();
    release = () => undefined;
});

describe('the connections an item can leave through', () => {
    it('are the ones that talk GraphQL for an operation, and no other', () => {
        release = registerOutboundPort(
            portOf([target('ws', 'websocket'), target('gql', 'graphql'), target('io', 'socketio')]),
        );

        expect(targetsFor('operation').map(({ id }) => id)).toEqual(['gql']);
    });

    it.each([
        ['message', ['ws']],
        ['socketio', ['io']],
    ] as const)('are the ones of its own transport for a %s', (kind, ids) => {
        release = registerOutboundPort(
            portOf([target('ws', 'websocket'), target('gql', 'graphql'), target('io', 'socketio')]),
        );

        expect(targetsFor(kind).map(({ id }) => id)).toEqual(ids);
    });

    it('are none while no feature put a port in the window', () => {
        expect(targetsFor('operation')).toEqual([]);
    });
});
