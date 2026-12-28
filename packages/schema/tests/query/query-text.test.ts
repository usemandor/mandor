import { describe, expect, it } from 'vitest';

import {
    encodeQueryName,
    encodeQueryPairTemplate,
    encodeQueryValue,
    isSentQueryRow,
    queryValueOf,
} from '../../src/query/query-text.js';
import {
    literalQueryText,
    readQueryText,
    sentPairTemplateOf,
    typedUrlText,
} from '../../src/index.js';

describe('the text of a query row on its way out', () => {
    it.each([
        ['a%20b', 'a%20b'],
        ['%2f%C3%A9', '%2f%C3%A9'],
        ['100%', '100%25'],
        ['%ZZ', '%25ZZ'],
        ['%%41', '%25%41'],
        ['a+b', 'a+b'],
        ['a b', 'a%20b'],
        ['é', '%C3%A9'],
        ['a*-._9', 'a*-._9'],
        ['', ''],
    ])('writes %j as %j', (written, sent) => {
        expect(encodeQueryName(written)).toBe(sent);
        expect(encodeQueryValue(written)).toBe(sent);
    });

    it.each(['/a/b:c@d', 'a,b', 'https://x.test/y?z', '!$()*~'])(
        'leaves %j as it was pasted, since a query holds it',
        (written) => {
            expect(encodeQueryName(written)).toBe(written);
            expect(encodeQueryValue(written)).toBe(written);
        },
    );

    /** `;` splits params on some servers, and Tomcat refuses the brackets and their kin. */
    it.each([
        ['x&y#z', 'x%26y%23z'],
        [';', '%3B'],
        ['[]{}|\\^`', '%5B%5D%7B%7D%7C%5C%5E%60'],
        ['\'"<>', '%27%22%3C%3E'],
    ])('still encodes %j', (written, sent) => {
        expect(encodeQueryName(written)).toBe(sent);
        expect(encodeQueryValue(written)).toBe(sent);
    });

    it('keeps an `=` in a value and encodes it in a name, where it would end the name', () => {
        expect(encodeQueryValue('abc==')).toBe('abc==');
        expect(encodeQueryName('abc==')).toBe('abc%3D%3D');
    });

    it('does not throw on half of a surrogate pair', () => {
        expect(encodeQueryValue('\ud800')).toBe('%EF%BF%BD');
    });
});

describe('a literal value written into a row', () => {
    it.each(['a%20b', 'a+b', '100%', '%ZZ', 'a b&c'])('arrives as %j again', (literal) => {
        const sent = encodeQueryValue(literalQueryText(literal));

        expect(new URLSearchParams(`q=${sent}`).get('q')).toBe(literal);
    });

    it('leaves alone what the row would have encoded anyway', () => {
        expect(literalQueryText('a b&{{x}} 100%')).toBe('a b&{{x}} 100%');
    });
});

describe('a query row as the server reads it', () => {
    it.each([
        ['a%20b+c%2B', 'a b c+'],
        ['%C3%A9', 'é'],
        ['100%', '100%'],
        ['%41%', 'A%'],
        ['%ZZ', '%ZZ'],
        ['%FF', '%FF'],
        ['{{a}}', '{{a}}'],
    ])('reads %j as %j', (written, read) => {
        expect(readQueryText(written)).toBe(read);
    });
});

describe('a query row written into the url of a file', () => {
    it('is spelled as it is sent, with its placeholders left to be filled', () => {
        expect(encodeQueryPairTemplate('a={{k}}', 'a&{{last}} b#%20+=/')).toBe(
            'a%3D{{k}}=a%26{{last}}%20b%23%20+=/',
        );
    });
});

describe('a text of a url sent as typed', () => {
    it('encodes only what the URL parser would drop or read as a fragment', () => {
        expect(typedUrlText('a b#c\td;[é]%20+')).toBe('a%20b%23c%09d;[é]%20+');
    });
});

describe('a row of the url kept in a file, by the setting', () => {
    it.each([
        ['unset', undefined, 'a%3B=x%20y{{z}}'],
        ['on', true, 'a%3B=x%20y{{z}}'],
        ['off', false, 'a;=x%20y{{z}}'],
    ])('is written as it is sent with encoding %s', (_case, encodeUrl, written) => {
        expect(sentPairTemplateOf(encodeUrl)('a;', 'x y{{z}}')).toBe(written);
    });
});

describe('a name written with no equals sign', () => {
    it('keeps no value on the wire, until a value is written', () => {
        expect(queryValueOf({ bare: true, value: '' }, '')).toBeNull();
        expect(queryValueOf({ bare: true, value: '1' }, '1')).toBe('1');
        expect(queryValueOf({ value: '' }, '')).toBe('');
    });

    it('is written alone into the url of a file, encoding on or off', () => {
        expect(encodeQueryPairTemplate('a b{{k}}', null)).toBe('a%20b{{k}}');
        expect(sentPairTemplateOf(false)('a;', null)).toBe('a;');
        expect(encodeQueryPairTemplate('', 'c')).toBe('=c');
    });

    it('goes out with a name or a value, and not when switched off', () => {
        expect(isSentQueryRow({ enabled: true, key: '', value: 'c' })).toBe(true);
        expect(isSentQueryRow({ enabled: true, key: 'a', value: '' })).toBe(true);
        expect(isSentQueryRow({ enabled: true, key: '', value: '' })).toBe(false);
        expect(isSentQueryRow({ enabled: false, key: 'a', value: '1' })).toBe(false);
    });
});
