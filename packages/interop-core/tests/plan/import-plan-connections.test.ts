import type { Connection } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import {
    connectionClaimFingerprint,
    claimOfHeld,
    importPlan,
    type ExistingResource,
    type ImportPlanEntry,
    type ImportResource,
} from '../../src/index.js';

const SOURCE = { kind: 'insomnia', sourceId: 'pasarela' } as const;

type Fields = Record<string, unknown>;

const FIELDS = {
    name: 'Pedidos',
    transport: 'websocket',
    url: 'wss://api.test/pedidos',
    headers: [{ key: 'X-Token', value: '{{token}}', enabled: true }],
    params: [{ key: 'sala', value: '1', enabled: true }],
    auth: { type: 'bearer', token: '{{token}}' },
};

function connection(fields: Fields = FIELDS): ImportResource {
    return {
        place: 'connection',
        itemKind: null,
        route: 'pedidos',
        name: 'Pedidos',
        fields,
        origin: { ...SOURCE, fingerprint: connectionClaimFingerprint('Pedidos', fields) },
        degradations: [],
    };
}

/** What the workspace holds after an import wrote a connection and a person made `edit` of it. */
function held(edit: Partial<Connection> = {}, written = connection()): ExistingResource {
    const fields = { id: 'pedidos', environmentId: null, ...written.fields, ...edit };

    return {
        place: 'connection',
        route: 'pedidos',
        name: 'Pedidos',
        origin: {
            ...written.origin,
            fingerprint: claimOfHeld('connection', 'Pedidos', written.fields),
        },
        fingerprint: claimOfHeld('connection', 'Pedidos', fields),
        fields,
    };
}

function updateOf(
    standing: ExistingResource,
    resource = connection(),
): ImportPlanEntry | undefined {
    return importPlan([resource], [standing], () => 'minted').entries[0];
}

describe('an update of a connection, next to the one that stands', () => {
    it('changes nothing when the file still holds what the document says', () => {
        expect(updateOf(held())).toMatchObject({
            class: 'update',
            selected: true,
            unchanged: true,
        });
    });

    it.each<[string, Partial<Connection>]>([
        ['name', { name: 'Otro' }],
        ['address', { url: 'wss://api.test/otros' }],
        ['transport', { transport: 'socketio' }],
        ['headers', { headers: [{ key: 'X-Token', value: 'mio', enabled: true }] }],
        ['query', { params: [{ key: 'sala', value: '2', enabled: true }] }],
        ['auth', { auth: { type: 'bearer', token: 'mio' } }],
    ])('starts out of the import when a person changed its %s', (_part, edit) => {
        const update = updateOf(held(edit));

        expect(update).toMatchObject({ class: 'update', selected: false });
        expect(update).not.toHaveProperty('unchanged');
    });

    it.each<[string, Partial<Connection>]>([
        ['a note', { description: 'Mis notas.' }],
        ['an environment', { environmentId: 'dev' }],
        ['settings', { retry: { attempts: 9 } }],
        ['scripts', { scripts: { onConnect: { source: 'log(1)' } } }],
    ])('takes %s the document does not say for no edit', (_part, added) => {
        const moved = connection({ ...FIELDS, url: 'wss://api.test/v2' });

        expect(updateOf(held(added))).toMatchObject({ selected: true, unchanged: true });

        const update = updateOf(held(added), moved);

        expect(update).toMatchObject({ class: 'update', selected: true });
        expect(update).not.toHaveProperty('unchanged');
    });

    it('keeps out of a part a person wrote and only this version of the document says', () => {
        const now = connection({ ...FIELDS, description: 'Canal de pedidos.' });

        expect(updateOf(held({ description: 'Mis notas.' }), now)).toMatchObject({
            selected: false,
        });
    });

    it('leaves alone the headers a person added to one whose document says nothing of them', () => {
        const { name, transport, url } = FIELDS;
        const server = connection({ name, transport, url });
        const mine = held({ headers: [{ key: 'X-Mine', value: '1', enabled: true }] }, server);

        expect(updateOf(mine, server)).toMatchObject({ selected: true, unchanged: true });
    });

    it('enters when the document says less than it did, and nobody touched the file', () => {
        const before = connection({ ...FIELDS, description: 'Canal de pedidos.' });
        const update = updateOf(held({}, before));

        expect(update).toMatchObject({ class: 'update', selected: true });
        expect(update).not.toHaveProperty('unchanged');
    });

    it('goes by the fingerprint alone when what the file says is not at hand', () => {
        const unread = { ...held({ description: 'Mis notas.' }), fields: undefined };

        expect(updateOf(unread)).toMatchObject({ class: 'update', selected: false });
    });

    it('is not told unchanged when the claim is another, though the file reads the same', () => {
        const old = { ...held(), origin: { ...SOURCE, fingerprint: 'old' } };

        expect(updateOf(old)).not.toHaveProperty('unchanged');
    });
});
