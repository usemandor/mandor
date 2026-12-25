import { describe, expect, it } from 'vitest';

import { connectionWrittenOf } from '../../src/resource/connection-written.js';

const HEADER = { key: 'X-Token', value: '{{token}}', enabled: true };

describe('what an import writes of a connection', () => {
    it('is its name, transport and address, and the headers it carries', () => {
        expect(
            connectionWrittenOf('Pedidos', {
                name: 'Pedidos en vivo',
                transport: 'socketio',
                url: 'https://api.test',
                headers: [HEADER],
            }),
        ).toEqual({
            name: 'Pedidos en vivo',
            transport: 'socketio',
            url: 'https://api.test',
            headers: [HEADER],
        });
    });

    it('takes the name of the resource when the document carries none', () => {
        expect(connectionWrittenOf('Pedidos', { url: 'wss://api.test' })).toMatchObject({
            name: 'Pedidos',
        });
        expect(connectionWrittenOf('Pedidos', { name: 7 })).toMatchObject({ name: 'Pedidos' });
    });

    it('reads a transport it does not know as the websocket', () => {
        expect(connectionWrittenOf('x', { transport: 'mqtt' })).toMatchObject({
            transport: 'websocket',
        });
        expect(connectionWrittenOf('x', {})).toMatchObject({ transport: 'websocket' });
    });

    it('has no address when the document carries none', () => {
        expect(connectionWrittenOf('x', { url: 12 })).toMatchObject({ url: '' });
        expect(connectionWrittenOf('x', {})).toMatchObject({ url: '' });
    });

    it('tells a document that lists no headers from one that says nothing of them', () => {
        expect(connectionWrittenOf('x', { headers: [] })).toMatchObject({ headers: [] });
        expect(connectionWrittenOf('x', {})).not.toHaveProperty('headers');
        expect(connectionWrittenOf('x', { headers: 'none' })).not.toHaveProperty('headers');
    });

    it('carries the query, notes, auth, settings and scripts of the document', () => {
        const fields = {
            params: [{ key: 'sala', value: '1', enabled: true }],
            description: 'Canal de pedidos.',
            auth: { type: 'bearer', token: '{{token}}' },
            websocket: { subprotocols: ['json'] },
            autoConnect: true,
            scripts: { onConnect: { source: 'log(1)' } },
        };

        expect(connectionWrittenOf('x', fields)).toMatchObject(fields);
    });

    it('carries the environment the document names, null included, and nothing when it names none', () => {
        expect(connectionWrittenOf('x', { environmentId: 'dev' })).toMatchObject({
            environmentId: 'dev',
        });
        expect(connectionWrittenOf('x', { environmentId: null })).toMatchObject({
            environmentId: null,
        });
        expect(connectionWrittenOf('x', {})).not.toHaveProperty('environmentId');
    });

    it('leaves out a part that is not valid and keeps the rest', () => {
        const written = connectionWrittenOf('x', { description: 5, params: [] });

        expect(written).not.toHaveProperty('description');
        expect(written).toMatchObject({ params: [] });
    });

    it('does not carry what a connection file keeps and an import does not write', () => {
        const written = connectionWrittenOf('x', { id: 'x', origin: { kind: 'mandor' }, extra: 1 });

        expect(Object.keys(written).toSorted()).toEqual(['name', 'transport', 'url']);
    });
});
