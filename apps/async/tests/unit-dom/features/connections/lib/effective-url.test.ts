import { type Connection, FACTORY_CONNECTION_DEFAULTS, parseConnection } from '@mandor/schema';
import type { VariableScope } from '@mandor/vars';
import { describe, expect, it } from 'vitest';

import { effectiveUrlOf } from '../../../../../src/renderer/features/connections/lib/effective-url.js';

function connectionOf(changes: Record<string, unknown>): Connection {
    return parseConnection({
        environmentId: null,
        headers: [],
        id: 'gateway',
        name: 'Gateway',
        transport: 'websocket',
        url: 'wss://gateway.example/socket',
        ...changes,
    });
}

const NO_SCOPE: VariableScope = [];

function environmentOf(values: Record<string, string>): VariableScope {
    return [{ name: 'environment', values }];
}

describe('effectiveUrlOf', () => {
    it('rides the enabled params after the query the url already carries', () => {
        const url = effectiveUrlOf(
            connectionOf({
                params: [
                    { key: 'room', value: '1', enabled: true },
                    { key: 'draft', value: 'x', enabled: false },
                    { key: 'team', value: 'a', enabled: true },
                ],
                url: 'wss://gateway.example/socket?live=1',
            }),
            NO_SCOPE,
        );

        expect(url).toBe('wss://gateway.example/socket?live=1&room=1&team=a');
    });

    it('shows a name with no equals sign, and a value with no name, as they leave', () => {
        const url = effectiveUrlOf(
            connectionOf({
                params: [
                    { bare: true, key: 'wsdl', value: '', enabled: true },
                    { key: '', value: 'c', enabled: true },
                ],
                url: 'wss://gateway.example/socket',
            }),
            NO_SCOPE,
        );

        expect(url).toBe('wss://gateway.example/socket?wsdl&=c');
    });

    it('shows a param as it leaves: the escape and the plus as written', () => {
        const url = effectiveUrlOf(
            connectionOf({ params: [{ key: 'q', value: 'a%20b+c d', enabled: true }] }),
            NO_SCOPE,
        );

        expect(url).toBe('wss://gateway.example/socket?q=a%20b+c%20d');
    });

    it('shows a param as typed with encoding off, on the connection or on the app', () => {
        const params = [{ key: 'q', value: 'x;y[1]&z=2', enabled: true }];
        const typed = 'wss://gateway.example/socket?q=x;y[1]&z=2';
        const handshake = { ...FACTORY_CONNECTION_DEFAULTS.handshake, encodeUrl: false };
        const off = { ...FACTORY_CONNECTION_DEFAULTS, handshake };

        expect(
            effectiveUrlOf(connectionOf({ handshake: { encodeUrl: false }, params }), NO_SCOPE),
        ).toBe(typed);
        expect(effectiveUrlOf(connectionOf({ params }), NO_SCOPE, off)).toBe(typed);
    });

    it('resolves the variables against the scope of the window', () => {
        const url = effectiveUrlOf(
            connectionOf({
                params: [{ key: 'token', value: '{{missing}}', enabled: true }],
                url: 'wss://{{host}}/socket',
            }),
            environmentOf({ host: 'gateway.example' }),
        );

        expect(url).toBe('wss://gateway.example/socket?token=%7B%7Bmissing%7D%7D');
    });

    /** The settings draw this on every change: a loop in the variables must not break them. */
    it('says the url of variables that loop with the name that closes the loop on it', () => {
        const looping = environmentOf({ edge: '{{host}}', host: '{{edge}}' });

        const url = effectiveUrlOf(connectionOf({ url: 'wss://{{host}}/socket' }), looping);

        expect(url).toBe('wss://{{host}}/socket');
    });

    it('says the url as it is when it does not parse, the placeholders on it', () => {
        const url = effectiveUrlOf(connectionOf({ url: 'wss://{{host}}/socket?room=1' }), NO_SCOPE);

        expect(url).toBe('wss://{{host}}/socket?room=1');
    });
});
