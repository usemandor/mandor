import type { Variable } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { tellableValueOf, templatedUrlOf } from '../../src/workspace/templated-url.js';

const VARIABLES: Variable[] = [
    { name: 'host', value: 'ws.pagos.test', enabled: true, secret: false },
    { name: 'room', value: 'general', enabled: false, secret: false },
    { name: 'key', value: 'k-123', enabled: true, secret: true },
];

describe('an address as a document writes it', () => {
    it('names each placeholder in single braces, with the value it has here', () => {
        expect(templatedUrlOf('wss://{{host}}/live', VARIABLES)).toEqual({
            url: 'wss://{host}/live',
            variables: { host: { default: 'ws.pagos.test' } },
        });
    });

    it('never tells the value of a secret, nor of one that is off or that nobody declares', () => {
        expect(templatedUrlOf('wss://{{host}}/{{room}}/{{key}}/{{gone}}', VARIABLES)).toEqual({
            url: 'wss://{host}/{room}/{key}/{gone}',
            variables: {
                host: { default: 'ws.pagos.test' },
                room: { default: '' },
                key: { default: '' },
                gone: { default: '' },
            },
        });
    });

    it('leaves an address without placeholders as it is written', () => {
        expect(templatedUrlOf('wss://a.test/{id}', VARIABLES)).toEqual({
            url: 'wss://a.test/{id}',
            variables: {},
        });
    });
});

describe('the value a document may tell of a variable', () => {
    it('is the one that is on and is no secret', () => {
        expect(tellableValueOf('host', VARIABLES)).toBe('ws.pagos.test');
        expect(tellableValueOf('room', VARIABLES)).toBeUndefined();
        expect(tellableValueOf('key', VARIABLES)).toBeUndefined();
    });

    it('is the last of two rows with one name, as it is sent, and none if any is a secret', () => {
        const row = { name: 'host', value: 'a.test', enabled: true, secret: false };
        const last = { ...row, value: 'b.test' };

        expect(tellableValueOf('host', [row, last])).toBe('b.test');
        expect(tellableValueOf('host', [row, { ...last, enabled: false }])).toBe('a.test');
        expect(tellableValueOf('host', [{ ...row, secret: true }, last])).toBeUndefined();
        expect(tellableValueOf('host', [row, { ...last, secret: true }])).toBeUndefined();
    });
});
