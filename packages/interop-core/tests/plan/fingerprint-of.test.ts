import { describe, expect, it } from 'vitest';

import { fingerprintOf } from '../../src/plan/fingerprint-of.js';

describe('fingerprintOf', () => {
    it('answers the same fingerprint for the same content, whatever the key order', () => {
        const first = fingerprintOf({ name: 'pedido', payload: '', schema: '{}' });
        const second = fingerprintOf({ schema: '{}', payload: '', name: 'pedido' });

        expect(first).toBe(second);
    });

    it('answers a different fingerprint when anything in the content changed', () => {
        expect(fingerprintOf({ name: 'pedido', payload: 'x' })).not.toBe(
            fingerprintOf({ name: 'pedido', payload: 'y' }),
        );
    });

    it('walks into the nested values', () => {
        expect(fingerprintOf({ a: { b: 1, c: 2 } })).toBe(fingerprintOf({ a: { c: 2, b: 1 } }));
        expect(fingerprintOf({ a: { b: 1 } })).not.toBe(fingerprintOf({ a: { b: 2 } }));
    });

    it('is FNV-1a over sixty-four bits, the same every earlier import wrote', () => {
        const content = { name: 'Ünïcødé 🚀', payload: '\uffff'.repeat(50) + 'x'.repeat(5000) };
        const written = JSON.stringify({ name: content.name, payload: content.payload });

        expect(fingerprintOf(content)).toBe(byBigInt(written));
    });
});

function byBigInt(written: string): string {
    let hash = 0xcbf29ce484222325n;

    for (const index of Array.from({ length: written.length }, (_, at) => at)) {
        hash = BigInt.asUintN(64, (hash ^ BigInt(written.charCodeAt(index))) * 0x100000001b3n);
    }

    return hash.toString(16).padStart(16, '0');
}
