import { REDACTED } from '@mandor/vars';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    answerRedactor,
    redactAnswer,
    redactMessage,
    redactedDocument,
    redactedText,
} from '../../src/secret/redact-message.js';
import { forgetSessionSecrets, rememberSessionSecrets } from '../../src/secret/session-secrets.js';

beforeEach(() => {
    rememberSessionSecrets(['tok_abcdefgh']);
});

afterEach(() => {
    forgetSessionSecrets();
});

describe('the hiding of what a server answered', () => {
    it('hides a short value, and one the server wrote back in base64', () => {
        rememberSessionSecrets(['123', 'secret12']);

        const hide = answerRedactor();

        expect(hide('pin 123')).toBe(`pin ${REDACTED}`);
        expect(hide('c2VjcmV0MTI=')).toBe(REDACTED);
    });

    /** An answer handed on whole: its headers and its body go through the same spellings. */
    it('hides every spelling of a value across a whole answer', () => {
        const answer = {
            headers: [['x-echo', btoa('tok_abcdefgh')]],
            body: { text: '{"token":"tok_abcdefgh"}' },
        };

        expect(redactAnswer(answer)).toEqual({
            headers: [['x-echo', REDACTED]],
            body: { text: `{"token":"${REDACTED}"}` },
        });
    });

    it('hands back the very answer that spells no secret', () => {
        const answer = { headers: [['x-echo', 'plain']] };

        expect(redactAnswer(answer)).toBe(answer);
        forgetSessionSecrets();
        expect(redactAnswer(answer)).toBe(answer);
    });
});

describe('redacting a message about to leave the process', () => {
    it('hides the value wherever it sits inside the message', () => {
        const message = redactMessage({
            connectionId: 'one',
            frames: [{ text: 'auth tok_abcdefgh' }],
        });

        expect(message).toEqual({
            connectionId: 'one',
            frames: [{ text: `auth ${REDACTED}` }],
        });
    });

    it('leaves numbers, booleans and nothing at all as they came', () => {
        expect(redactMessage({ at: 17, open: true, detail: null })).toEqual({
            at: 17,
            open: true,
            detail: null,
        });
    });

    it('keeps numbers, booleans and nothing at all beside a value it hides', () => {
        expect(redactMessage({ at: 17, open: true, detail: null, text: 'tok_abcdefgh' })).toEqual({
            at: 17,
            open: true,
            detail: null,
            text: REDACTED,
        });
    });

    it('hands the message back as it came when the session holds nothing to hide', () => {
        const message = { frames: [{ text: 'auth tok_abcdefgh' }] };

        forgetSessionSecrets();

        expect(redactMessage(message)).toBe(message);
    });

    /** Every answer of the window passes here: one that hides nothing is not copied for it. */
    it('hands back as it came a message that spells no secret, however deep it goes', () => {
        const message = { items: [{ name: 'pedidos', headers: [{ value: 'tok_abcdefg' }] }] };

        expect(redactMessage(message)).toBe(message);
    });

    it('copies the message that spells a secret, and leaves the one it was handed alone', () => {
        const message = { items: [{ name: 'pedidos' }, { headers: [{ value: 'tok_abcdefgh' }] }] };

        const redacted = redactMessage(message);

        expect(redacted).toEqual({
            items: [{ name: 'pedidos' }, { headers: [{ value: REDACTED }] }],
        });
        expect(message.items[1]).toEqual({ headers: [{ value: 'tok_abcdefgh' }] });
    });

    it('hides the value in a message that is only a string', () => {
        expect(redactMessage('tok_abcdefgh')).toBe(REDACTED);
    });

    it('hides the value in the text of a file about to be written', () => {
        expect(redactedText('token=tok_abcdefgh; rest')).toBe(`token=${REDACTED}; rest`);
    });
});

describe('redacting a document still data', () => {
    it('answers an object with the same keys, the values hidden however deep', () => {
        rememberSessionSecrets(['s3cr3t-value']);

        expect(
            redactedDocument({ info: { title: 'Pasarela' }, examples: ['token s3cr3t-value'] }, []),
        ).toEqual({ info: { title: 'Pasarela' }, examples: [`token ${REDACTED}`] });
    });

    it('hides a value the machine keeps and the session never learned', () => {
        rememberSessionSecrets(['s3cr3t-value']);

        expect(
            redactedDocument({ one: 's3cr3t-value', two: 'tok_9f4c2ae7' }, ['tok_9f4c2ae7']),
        ).toEqual({ one: REDACTED, two: REDACTED });
    });
});

/** Past a few values they are looked up another way: a document hides those of both lists alike. */
describe('redacting a document with many values on one side', () => {
    const MANY = Array.from({ length: 100 }, (_, at) => `token-${String(at)}-value`);
    const document = { one: 'token-99-value', two: 'tok_abcdefgh', three: 'kept-by-machine' };
    const hidden = { one: REDACTED, two: REDACTED, three: REDACTED };

    it('hides them when the session holds many', () => {
        rememberSessionSecrets(MANY);

        expect(redactedDocument(document, ['kept-by-machine'])).toEqual(hidden);
    });

    it('hides them when the machine keeps many', () => {
        expect(redactedDocument(document, [...MANY, 'kept-by-machine'])).toEqual(hidden);
    });
});

/** How many times a text is searched or cut while a message is looked through. */
function searches(message: unknown): number {
    const spies = [
        vi.spyOn(String.prototype, 'includes'),
        vi.spyOn(String.prototype, 'indexOf'),
        vi.spyOn(String.prototype, 'split'),
    ];

    redactMessage(message);

    const calls = spies.reduce((total, spy) => total + spy.mock.calls.length, 0);

    vi.restoreAllMocks();

    return calls;
}

describe('a session that holds many secrets', () => {
    it('looks through a message no more times with many of them than with one', () => {
        const message = { frames: [{ text: 'nothing to hide here' }, { text: 'nor here' }] };

        redactMessage(message);

        const withOne = searches(message);

        rememberSessionSecrets(Array.from({ length: 500 }, (_, at) => `token-${String(at)}-value`));
        redactMessage(message);

        expect(searches(message)).toBeLessThanOrEqual(withOne);
    });

    it('hides whole two values that overlap in what is written', () => {
        rememberSessionSecrets(['abcdefghij', 'ghijklmnop']);

        expect(redactedText('x abcdefghijklmnop y')).toBe(`x ${REDACTED} y`);
    });

    it('marks apart two values that only touch', () => {
        expect(redactedText('tok_abcdefghtok_abcdefgh')).toBe(`${REDACTED}${REDACTED}`);
    });

    it('hides in an answer only what it held when the redactor was made', () => {
        const hide = answerRedactor();

        rememberSessionSecrets(['learnt-later']);

        expect(hide('tok_abcdefgh learnt-later')).toBe(`${REDACTED} learnt-later`);
        expect(answerRedactor()('learnt-later')).toBe(REDACTED);
    });
});

/** A binary frame is recorded as base64, where no spelling of a value lines up. */
describe('the hiding inside recorded bytes', () => {
    const base64 = (text: string): string => Buffer.from(text).toString('base64');

    it('reads the bytes of a binary record and hides the value inside them', () => {
        const record = { binary: true, data: base64('x=tok_abcdefgh;'), size: 15 };

        expect(redactMessage({ records: [record] })).toEqual({
            records: [{ binary: true, data: base64(`x=${REDACTED};`), size: 15 }],
        });
    });

    it('keeps the bytes of a record that holds no value beside a text that does', () => {
        const data = Buffer.from([0xff, 0xfe, 0x00]).toString('base64');
        const message = { text: 'tok_abcdefgh', record: { binary: true, data } };

        expect(redactMessage(message)).toEqual({
            text: REDACTED,
            record: { binary: true, data },
        });
    });

    it('hides a value inside the correlation data of an MQTT message', () => {
        const properties = { correlationData: base64('k-tok_abcdefgh'), contentType: 'x' };

        expect(redactMessage({ data: '', properties })).toEqual({
            data: '',
            properties: { correlationData: base64(`k-${REDACTED}`), contentType: 'x' },
        });
    });

    it('leaves a binary record that holds no value as it came', () => {
        const record = { binary: true, data: base64('plain bytes') };

        expect(redactMessage(record)).toBe(record);
    });
});
