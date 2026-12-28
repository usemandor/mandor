import { describe, expect, it } from 'vitest';

import { pythonCommandOf } from '../../src/snippet/python-command.js';
import type { SnippetRequest } from '../../src/snippet/snippet-request.js';
import { TYPED_FORM } from './typed-form.js';

const get: SnippetRequest = {
    method: 'GET',
    url: 'https://h.example.test/s?q=a%20b',
    headers: [['Accept', 'application/json']],
    body: { type: 'none' },
};

describe('the Python a request is copied as', () => {
    it('writes a GET with its headers', () => {
        expect(pythonCommandOf(get)).toBe(
            [
                'import requests',
                '',
                'url = "https://h.example.test/s?q=a%20b"',
                '',
                'headers = {',
                '    "Accept": "application/json",',
                '}',
                '',
                'response = requests.request("GET", url, headers=headers)',
                '',
                'print(response.text)',
            ].join('\n'),
        );
    });

    it('leaves the headers out of the call when there are none', () => {
        expect(pythonCommandOf({ ...get, headers: [] })).toBe(
            [
                'import requests',
                '',
                'url = "https://h.example.test/s?q=a%20b"',
                '',
                'response = requests.request("GET", url)',
                '',
                'print(response.text)',
            ].join('\n'),
        );
    });

    /** `requests` sends a `str` body as Latin-1: past ASCII the copy sends the UTF-8 bytes. */
    it('sends a body past ASCII as UTF-8 bytes and an ASCII one as it is', () => {
        const body = (text: string) => ({ type: 'text', contentType: 'text/plain', text }) as const;
        const accented = pythonCommandOf({ ...get, method: 'POST', body: body('café') });
        const plain = pythonCommandOf({ ...get, method: 'POST', body: body('cafe') });

        expect(accented).toContain('payload = "café".encode("utf-8")\n');
        expect(plain).toContain('payload = "cafe"\n');
    });

    it('sends a text body as typed and says its type unless the request already did', () => {
        const json = { type: 'text', contentType: 'application/json', text: '{"a":1}' } as const;
        const code = pythonCommandOf({ ...get, method: 'POST', headers: [], body: json });
        const named = pythonCommandOf({
            ...get,
            method: 'POST',
            headers: [['content-type', 'application/vnd.api+json']],
            body: json,
        });

        expect(code).toContain('payload = "{\\"a\\":1}"\n');
        expect(code).toContain('    "Content-Type": "application/json",\n');
        expect(code).toContain('requests.request("POST", url, data=payload, headers=headers)');
        expect(named).toContain('    "content-type": "application/vnd.api+json",\n');
        expect(named).not.toContain('"Content-Type"');
    });

    it('sends a urlencoded body as its fields, a name given twice kept twice', () => {
        const code = pythonCommandOf({
            ...get,
            method: 'PUT',
            headers: [],
            body: {
                type: 'urlencoded',
                fields: [
                    ['a', '1'],
                    ['a', 'x y'],
                ],
            },
        });

        expect(code).toContain('payload = [\n    ("a", "1"),\n    ("a", "x y"),\n]\n');
        expect(code).toContain('requests.request("PUT", url, data=payload)');
    });

    it('sends a form with each file opened from its path, and never a boundary of its own', () => {
        const code = pythonCommandOf({
            ...get,
            method: 'POST',
            headers: [['Content-Type', 'multipart/form-data; boundary=x']],
            body: {
                type: 'form',
                fields: [
                    { name: 'a', value: '1', kind: 'text' },
                    { name: 'doc', value: 'C:\\in\\report.pdf', kind: 'file' },
                    { name: 'pic', value: 'img/me.png', kind: 'file' },
                ],
            },
        });

        expect(code).toBe(
            [
                'import requests',
                '',
                'url = "https://h.example.test/s?q=a%20b"',
                '',
                'files = [',
                '    ("a", (None, "1")),',
                '    ("doc", ("report.pdf", open("C:\\\\in\\\\report.pdf", "rb"))),',
                '    ("pic", ("me.png", open("img/me.png", "rb"))),',
                ']',
                '',
                'response = requests.request("POST", url, files=files)',
                '',
                'print(response.text)',
            ].join('\n'),
        );
    });

    it('joins the values of a header named twice, which a dict would lose', () => {
        const code = pythonCommandOf({
            ...get,
            headers: [
                ['Accept', 'text/html'],
                ['accept', 'application/json'],
            ],
        });

        expect(code).toContain('    "Accept": "text/html, application/json",\n');
        expect(code).not.toContain('"accept"');
    });

    /**
     * A collection pulled from someone else names every text. Each one goes through one literal
     * writer, so none closes its quotes or breaks its line, and the body is never parsed into a
     * dict whose keys could.
     */
    describe('with hostile values', () => {
        it('keeps a header name that tries to close the literal inside it', () => {
            const code = pythonCommandOf({ ...get, headers: [['x"); evil("', 'v']] });

            expect(code).toContain('    "x\\"); evil(\\"": "v",\n');
        });

        it('keeps a header value that ends in a backslash from escaping its closing quote', () => {
            const code = pythonCommandOf({ ...get, headers: [['X-Path', 'C:\\temp\\']] });

            expect(code).toContain('    "X-Path": "C:\\\\temp\\\\",\n');
        });

        it('sends a JSON body with a quote in a key as the text, never as a dict', () => {
            const text = '{"k\\"": "v"}';
            const code = pythonCommandOf({
                ...get,
                method: 'POST',
                headers: [],
                body: { type: 'text', contentType: 'application/json', text },
            });

            expect(code).toContain('payload = "{\\"k\\\\\\"\\": \\"v\\"}"\n');
            expect(code).not.toContain('{ "k');
        });

        it('keeps a file path with both quotes inside its literal', () => {
            const code = pythonCommandOf({
                ...get,
                method: 'POST',
                headers: [],
                body: {
                    type: 'form',
                    fields: [{ name: 'f', value: 'a/it\'s "x".png', kind: 'file' }],
                },
            });

            expect(code).toContain(
                '    ("f", ("it\'s \\"x\\".png", open("a/it\'s \\"x\\".png", "rb"))),\n',
            );
        });

        it('writes a newline, a tab and other controls as escapes, on one line', () => {
            const code = pythonCommandOf({
                ...get,
                headers: [['X-Multi', 'a\nb\r\tc\u0001d\u007fe']],
            });

            expect(code).toContain('    "X-Multi": "a\\nb\\r\\tc\\x01d\\x7fe",\n');
        });

        it('quotes the method and the URL too', () => {
            const code = pythonCommandOf({
                ...get,
                method: 'GET", evil("',
                url: 'https://h.example.test/"\\\n',
            });

            expect(code).toContain('url = "https://h.example.test/\\"\\\\\\n"\n');
            expect(code).toContain('requests.request("GET\\", evil(\\"", url');
        });
    });
});

describe('the type a form field names', () => {
    it('is said on its part', () => {
        const code = pythonCommandOf(TYPED_FORM);

        expect(code).toContain('("data", (None, "{}", "application/json"))');
        expect(code).toContain('open("img/me.png", "rb"), "image/x-me"))');
    });
});
