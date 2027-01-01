import { describe, expect, it } from 'vitest';

import { contractOf, roundTrip } from '../contract-of.js';

const CONTRACT = contractOf(`
import "google/protobuf/any.proto";
import "google/protobuf/duration.proto";
message M { google.protobuf.Any any = 1; }
message Box { string label = 1; google.protobuf.Any inside = 2; }
`);

const TYPE = 'type.googleapis.com/t.Box';
const DURATION = 'type.googleapis.com/google.protobuf.Duration';

function failureOf(any: unknown): () => unknown {
    return () => roundTrip(CONTRACT, 't.M', { any });
}

describe('an Any written by hand', () => {
    it('packs a message of the contract, one inside another too', () => {
        const any = { '@type': TYPE, label: 'a', inside: { '@type': DURATION, value: '2s' } };

        expect(roundTrip(CONTRACT, 't.M', { any })).toEqual({ any });
        expect(roundTrip(CONTRACT, 't.M', { any: {} })).toEqual({ any: {} });
    });

    it('is not dropped without a word when it does not say its type', () => {
        expect(failureOf({ label: 'a' })).toThrow('any: needs "@type"');
        expect(failureOf({ '@type': '' })).toThrow('any: needs "@type"');
        expect(failureOf({ '@type': 'x/t.Nothing' })).toThrow(
            'any.@type: the contract has no message "x/t.Nothing"',
        );
    });

    it('names what is wrong inside it', () => {
        expect(failureOf({ '@type': TYPE, nope: 1 })).toThrow('any.nope: is not a field');
        expect(failureOf({ '@type': DURATION, value: '2s', more: 1 })).toThrow(
            'any.more: only "@type" and "value" go here',
        );
        expect(failureOf({ '@type': DURATION, value: 'soon' })).toThrow('any.value: invalid');
    });
});
