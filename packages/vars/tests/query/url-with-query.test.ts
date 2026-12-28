import { describe, expect, it } from 'vitest';

import { urlWithQuery } from '../../src/index.js';

describe('a url with its query appended', () => {
    it('keeps the query it already had as it was, and the fragment last', () => {
        const url = urlWithQuery('http://h.test/x?a=1%202+3#top', { written: [['b', '2']] });

        expect(url).toBe('http://h.test/x?a=1%202+3&b=2#top');
    });

    it('writes the rows first and the literal pairs after them', () => {
        const url = urlWithQuery('http://h.test/x', {
            written: [['q%20', 'a+b']],
            literal: [['key', 'a+b %20']],
        });

        expect(url).toBe('http://h.test/x?q%20=a+b&key=a%2Bb+%2520');
    });

    it('writes a row with the characters a query holds as they are', () => {
        const url = urlWithQuery('http://h.test/x', {
            written: [['next=a', '/a/b:c@d?x=1,2']],
        });

        expect(url).toBe('http://h.test/x?next%3Da=/a/b:c@d?x=1,2');
    });

    it('leaves a url with nothing to add as the parser reads it', () => {
        expect(urlWithQuery('http://h.test', { written: [] })).toBe('http://h.test/');
    });

    it('throws on a url that is not absolute', () => {
        expect(() => urlWithQuery('/x', { written: [] })).toThrow(TypeError);
    });

    it('keeps a `&` and a `#` of a value inside it, after a query written in the url', () => {
        const url = urlWithQuery('http://h.test/x?a=1', { written: [['q', 'b&c#d']] });

        expect(url).toBe('http://h.test/x?a=1&q=b%26c%23d');
    });

    /** The setter of `search` takes one leading `?` for its own. */
    it('keeps the `?` a row starts with', () => {
        expect(urlWithQuery('http://h.test/x', { written: [['?a', '1']] })).toBe(
            'http://h.test/x??a=1',
        );
    });

    it('keeps the second `?` of a query written in the url', () => {
        expect(urlWithQuery('http://h.test/x??b=1', { written: [['c', '2']] })).toBe(
            'http://h.test/x??b=1&c=2',
        );
    });
});

describe('a url with its query appended as typed', () => {
    it('writes the rows as they are, and encodes only what a request cannot hold', () => {
        const url = urlWithQuery('http://h.test/x', {
            written: [['?q;[1]', 'a%zz&b=c 100% "<#>é\t\n ']],
            encode: false,
        });

        expect(url).toBe('http://h.test/x??q;[1]=a%zz&b=c%20100%%20%22%3C%23%3E%C3%A9%09%0A%20');
    });

    it('still encodes a literal pair: a credential arrives as it is', () => {
        const url = urlWithQuery('http://h.test/x', {
            written: [['a', 'x;y']],
            literal: [['key', 'a;b&c']],
            encode: false,
        });

        expect(url).toBe('http://h.test/x?a=x;y&key=a%3Bb%26c');
    });
});

describe('a variable left in the host', () => {
    it('keeps the name it was written with, though a host is written in lower case', () => {
        const url = urlWithQuery('http://{{authUrl}}.{{Domain}}/{{path}}?q={{Query}}', {
            written: [['a', '{{Row}}']],
            encode: false,
        });

        expect(url).toBe('http://{{authUrl}}.{{Domain}}/%7B%7Bpath%7D%7D?q={{Query}}&a={{Row}}');
    });
});

describe('a pair with no value at all', () => {
    it.each([true, false])('is written without the equals sign, encode %s', (encode) => {
        const url = urlWithQuery('http://h.test/x', {
            written: [
                ['wsdl', null],
                ['a', ''],
                ['', 'c'],
            ],
            encode,
        });

        expect(url).toBe('http://h.test/x?wsdl&a=&=c');
    });
});
