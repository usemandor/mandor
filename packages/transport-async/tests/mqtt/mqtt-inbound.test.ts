import { describe, expect, it } from 'vitest';

import { farewellOf, messageOf, refusalOf } from '../../src/mqtt/mqtt-inbound.js';
import { messagePropertiesOf, wireProperties } from '../../src/mqtt/mqtt-properties.js';
import { brokerAnswerOf, reasonWordsOf } from '../../src/mqtt/mqtt-reason.js';
import { firstPacketSize } from '../../src/mqtt/password-only-connect.js';

const PUBLISH = {
    cmd: 'publish',
    topic: 't',
    payload: '',
    qos: 0,
    dup: false,
    retain: false,
} as const;

describe('what a broker says, put in words', () => {
    it('reads the code of either version off a CONNACK', () => {
        expect(refusalOf({ cmd: 'connack', sessionPresent: false })).toBeUndefined();
        expect(refusalOf({ cmd: 'connack', sessionPresent: false, returnCode: 5 })).toMatchObject({
            code: 5,
            reason: 'Not authorized',
        });
    });

    it.each([
        ['3.1.1', { returnCode: 1 }],
        ['5', { reasonCode: 132 }],
    ])('tells a version the broker does not speak from any other refusal, in %s', (_in, said) => {
        const refused = refusalOf({ cmd: 'connack', sessionPresent: false, ...said });
        const other = refusalOf({ cmd: 'connack', sessionPresent: false, returnCode: 5 });

        expect(refused?.error.reason).toBe('mqtt-version');
        expect(other?.error.reason).toBe('rejected');
    });

    it('takes a DISCONNECT without a code as a normal one', () => {
        expect(farewellOf({ cmd: 'disconnect' }).code).toBe(0);
    });

    it('names the codes of a DISCONNECT and of a PUBCOMP as the specification does', () => {
        expect(farewellOf({ cmd: 'disconnect' }).reason).toBe('Normal disconnection');
        expect(reasonWordsOf(146)).toBe('Packet identifier not found');
    });

    it('names a code the specification does not, and adds the words of the broker', () => {
        expect(reasonWordsOf(200)).toBe('Reason 200');
        expect(reasonWordsOf(135, '')).toBe('Not authorized');
        expect(reasonWordsOf(135, 'no such user')).toBe('Not authorized: no such user');
        expect(brokerAnswerOf(0, 'fine')).toEqual({});
        expect(brokerAnswerOf(16, undefined)).toEqual({
            reasonCode: 16,
            reason: 'No matching subscribers',
        });
    });

    it('keeps every value of a user property sent twice', () => {
        const pairs = [
            ['a', '1'],
            ['a', '2'],
            ['b', '3'],
        ] as const;

        expect(messagePropertiesOf(wireProperties({ userProperties: pairs }))).toEqual({
            userProperties: pairs,
        });
        expect(wireProperties({ userProperties: [] })).toEqual({});
        expect(messagePropertiesOf({ subscriptionIdentifier: [1, 2] })).toEqual({
            subscriptionIds: [1, 2],
        });
    });

    it('carries no properties on a message that had none', () => {
        expect(messagePropertiesOf({})).toBeUndefined();
        expect(messageOf('t', Buffer.from('é'), PUBLISH)).toEqual({
            kind: 'text',
            data: 'é',
            event: 't',
            qos: 0,
        });
    });

    it('knows no size of a packet whose header is not whole', () => {
        expect(firstPacketSize(Buffer.from([0x10]))).toBeUndefined();
        expect(firstPacketSize(Buffer.from([0x10, 0x80]))).toBeUndefined();
    });
});
