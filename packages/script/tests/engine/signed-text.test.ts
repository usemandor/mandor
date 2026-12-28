import { describe, expect, it } from 'vitest';

import { resolveText } from '@mandor/vars';

import {
    bytesOfText,
    fillSecrets,
    fillText,
    signingText,
    unfilledName,
} from '../../src/engine/signed-text.js';
import { SENT, textOf } from './signing-support.js';

describe('fillText', () => {
    const signing = signingText(SENT, ['apiSecret']);

    it.each([
        '{{host}}/{{url}}?{{shared}}&{{handed}}&{{set}}',
        '{"x":"\\{{host}}","y":"\\\\{{host}}"}',
        '{{nests}} {{a}} {{unknown}} {{ host }} {{',
    ])('writes %s as a send does', (template) => {
        expect(fillText(template, signing).bytes).toBe(
            bytesOfText(resolveText(template, SENT).text),
        );
    });

    it('says whether a secret went in, through another value too', () => {
        expect(fillText('{{url}}', signing).secret).toBe(true);
        expect(fillText('{{shared}} {{nests}}', signing).secret).toBe(false);
    });

    it('fails for a secret with no value, and names it', () => {
        expect(() => fillText('x={{gone}}', textOf({ gone: null }))).toThrow(
            'the secret "gone" has no value to sign with',
        );
    });
});

describe('another name of $uuid', () => {
    it('signs the uuid of the send, and says it is made anew', () => {
        const filled = fillText('{{$uuid}} {{$guid}}', textOf({}));
        const [uuid, same] = filled.bytes.split(' ');

        expect(same).toBe(uuid);
        expect(filled.dynamic).toEqual(['$uuid', '$guid']);
    });

    it('is told among the bytes a script made', () => {
        expect(fillSecrets(bytesOfText('{{$randomUUID}}'), textOf({})).dynamic).toEqual([
            '$randomUUID',
        ]);
    });
});

/** Two backslashes spell one of themselves: the braces after them are a name again. */
describe('a name after backslashes', () => {
    const signing = textOf({ key: 'k1' });

    it.each([1, 2, 3, 4])('is filled in bytes as a send fills it: %i', (count) => {
        const template = `${'\\'.repeat(count)}{{key}}`;
        const filled = fillSecrets(bytesOfText(template), signing);

        expect(filled.secret).toBe(count % 2 === 0);
        expect(filled.bytes.endsWith(count % 2 === 0 ? 'k1' : '{{key}}')).toBe(true);
    });

    it.each([1, 2, 3, 4])('is one a key still lacks after an even run: %i', (count) => {
        const bytes = bytesOfText(`${'\\'.repeat(count)}{{other}}`);

        expect(unfilledName(bytes)).toBe(count % 2 === 0 ? 'other' : undefined);
    });
});

describe('a run that was given no secrets', () => {
    it('says so, and not that the secret has no value', () => {
        const signing = signingText(undefined, ['apiSecret']);

        expect(() => fillText('{{apiSecret}}', signing)).toThrow(
            'this script was given no secrets: write mandor.crypto in it to sign with "apiSecret"',
        );
    });
});

describe('fillSecrets', () => {
    const signing = textOf({ é: 'ñandú', gone: null });

    it('writes the value in UTF-8 where the name is, and says it did', () => {
        const filled = fillSecrets(bytesOfText('k={{é}}&n={{other}}'), signing);

        expect(filled).toMatchObject({ bytes: bytesOfText('k=ñandú&n={{other}}'), secret: true });
        expect(unfilledName(filled.bytes)).toBe('other');
    });

    it('leaves an escaped name and a plain variable as they are', () => {
        const text = bytesOfText('\\{{é}} {{host}}');

        expect(fillSecrets(text, signingText(SENT, ['é']))).toMatchObject({
            bytes: text,
            secret: false,
        });
    });

    /** A value that is its own name is left as it is by a send: there is nothing to sign with. */
    it('fails for a secret whose value is its own name', () => {
        const own = textOf({ k: '{{k}}' });

        expect(() => fillSecrets(bytesOfText('{{k}}'), own)).toThrow(
            'the secret "k" has no value to sign with',
        );
    });

    it('fails for a secret with no value, and names it', () => {
        expect(() => fillSecrets(bytesOfText('{{gone}}'), signing)).toThrow(
            'the secret "gone" has no value to sign with',
        );
    });
});

describe('the names no value of which may show', () => {
    it('are those withheld, when no level marks a secret of its own', () => {
        const levels = [{ name: 'environment' as const, values: { host: 'a.test' } }];

        expect([...signingText(levels, ['apiSecret']).secretNames]).toEqual(['apiSecret']);
    });
});
