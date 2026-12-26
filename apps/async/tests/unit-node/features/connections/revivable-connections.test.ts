import {
    type Connection,
    type ConnectionDefaults,
    FACTORY_CONNECTION_DEFAULTS,
} from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { revivableConnections } from '../../../../src/renderer/features/connections/lib/revivable-connections.js';

function connection(id: string, retry?: Connection['retry']): Connection {
    return {
        id,
        name: id,
        transport: 'websocket',
        url: `wss://example.test/${id}`,
        headers: [],
        environmentId: null,
        ...(retry === undefined ? {} : { retry }),
    };
}

function idsOf(connections: readonly Connection[]): string[] {
    return connections.map((each) => each.id);
}

/** The app's defaults with its reconnecting changed: what a connection that names nothing obeys. */
function retryingBy(retry: Partial<ConnectionDefaults['retry']>): ConnectionDefaults {
    return {
        ...FACTORY_CONNECTION_DEFAULTS,
        retry: { ...FACTORY_CONNECTION_DEFAULTS.retry, ...retry },
    };
}

describe('the connections that open again when the network returns', () => {
    it('are the marked ones, in the order of the list', () => {
        const state = {
            connections: [connection('alpha'), connection('beta'), connection('gamma')],
            revivable: { gamma: true, alpha: true } as const,
        };

        expect(idsOf(revivableConnections(state, FACTORY_CONNECTION_DEFAULTS))).toEqual([
            'alpha',
            'gamma',
        ]);
    });

    it('are none when nothing was marked', () => {
        const state = { connections: [connection('alpha')], revivable: {} };

        expect(revivableConnections(state, FACTORY_CONNECTION_DEFAULTS)).toEqual([]);
    });

    it('leave out a mark whose connection no longer exists', () => {
        const state = { connections: [connection('alpha')], revivable: { ghost: true } as const };

        expect(revivableConnections(state, FACTORY_CONNECTION_DEFAULTS)).toEqual([]);
    });

    it('leave out a connection whose person turned reconnecting off', () => {
        const state = {
            connections: [connection('alpha', { enabled: false }), connection('beta')],
            revivable: { alpha: true, beta: true } as const,
        };

        expect(idsOf(revivableConnections(state, FACTORY_CONNECTION_DEFAULTS))).toEqual(['beta']);
    });

    it('keep a connection whose policy names the tries and not the switch', () => {
        const state = {
            connections: [connection('alpha', { attempts: 3 })],
            revivable: { alpha: true } as const,
        };

        expect(idsOf(revivableConnections(state, FACTORY_CONNECTION_DEFAULTS))).toEqual(['alpha']);
    });

    /** A connection that names nothing obeys the app: reconnecting off there is off for it too. */
    it('leave out a connection that follows the app, when the app turned reconnecting off', () => {
        const state = {
            connections: [connection('alpha'), connection('beta', { enabled: true })],
            revivable: { alpha: true, beta: true } as const,
        };

        expect(idsOf(revivableConnections(state, retryingBy({ enabled: false })))).toEqual([
            'beta',
        ]);
    });

    it("leave out a connection that tries no time, by its own policy or the app's", () => {
        const state = {
            connections: [connection('alpha'), connection('beta', { attempts: 0 })],
            revivable: { alpha: true, beta: true } as const,
        };

        expect(revivableConnections(state, retryingBy({ attempts: 0 }))).toEqual([]);
        expect(idsOf(revivableConnections(state, FACTORY_CONNECTION_DEFAULTS))).toEqual(['alpha']);
    });
});
