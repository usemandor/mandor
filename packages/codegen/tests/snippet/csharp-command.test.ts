import { describe, expect, it } from 'vitest';

import { csharpCommandOf } from '../../src/snippet/csharp-command.js';
import { get, programOf, typed } from './csharp-program.js';
import { TYPED_FORM } from './typed-form.js';

describe('the C# a request is copied as', () => {
    it('writes a GET with its headers and nothing else', () => {
        expect(csharpCommandOf(get)).toBe(
            programOf(
                '"GET"',
                '"https://h.example.test/s?q=a%20b"',
                [],
                ['request.Headers.TryAddWithoutValidation("Accept", "application/json");'],
            ),
        );
    });

    it('adds no header when the request has none', () => {
        expect(csharpCommandOf({ ...get, headers: [] })).toBe(
            programOf('"GET"', '"https://h.example.test/s?q=a%20b"', []),
        );
    });

    /**
     * A collection pulled from someone else names the headers. A name that closes the literal
     * runs what follows when the copied program does: every string goes through one writer that
     * escapes the quote, the backslash and every control character.
     */
    it('keeps a hostile header name and a value ending in a backslash inside their literals', () => {
        const code = csharpCommandOf({
            ...get,
            headers: [
                ['x"); evil("', 'v'],
                ['X-Tail', 'ends\\'],
            ],
        });

        expect(code).toBe(
            programOf(
                '"GET"',
                '"https://h.example.test/s?q=a%20b"',
                [],
                [
                    String.raw`request.Headers.TryAddWithoutValidation("x\"); evil(\"", "v");`,
                    String.raw`request.Headers.TryAddWithoutValidation("X-Tail", "ends\\");`,
                ],
            ),
        );
    });

    it('escapes the method and the URL too', () => {
        const code = csharpCommandOf({
            ...get,
            method: 'G"E\\T',
            url: 'https://h.example.test/"\\',
            headers: [],
        });

        expect(code).toBe(
            programOf(String.raw`"G\"E\\T"`, String.raw`"https://h.example.test/\"\\"`, []),
        );
    });

    it('sends a text body as typed, with its content type as written', () => {
        const code = csharpCommandOf({
            ...get,
            method: 'POST',
            headers: [],
            body: {
                type: 'text',
                contentType: 'application/json; charset=utf-8',
                text: '{"a":1}',
            },
        });

        expect(code).toBe(
            programOf(
                '"POST"',
                '"https://h.example.test/s?q=a%20b"',
                [String.raw`    Content = new StringContent("{\"a\":1}"),`],
                typed('application/json; charset=utf-8'),
            ),
        );
    });

    it('puts the Content-Type of the request on the content, not among the headers', () => {
        const code = csharpCommandOf({
            ...get,
            method: 'POST',
            headers: [
                ['content-type', 'application/vnd.api+json'],
                ['Content-Length', '7'],
                ['X-A', '1'],
            ],
            body: { type: 'text', contentType: 'text/plain', text: 'abc' },
        });

        expect(code).toBe(
            programOf(
                '"POST"',
                '"https://h.example.test/s?q=a%20b"',
                ['    Content = new StringContent("abc"),'],
                [
                    'request.Headers.TryAddWithoutValidation("X-A", "1");',
                    ...typed('application/vnd.api+json'),
                ],
            ),
        );
    });

    it('writes a line break, a tab and the control characters as escapes', () => {
        const code = csharpCommandOf({
            ...get,
            method: 'POST',
            headers: [],
            body: {
                type: 'text',
                contentType: 'text/plain',
                text: 'line1\nline2\r\tend\0\u0001\u007f\u0085\u2028',
            },
        });

        expect(code).toContain(
            String.raw`    Content = new StringContent("line1\nline2\r\tend\0\u0001\u007f\u0085\u2028")`,
        );
    });

    it('keeps accents and astral characters as they are', () => {
        const code = csharpCommandOf({
            ...get,
            method: 'POST',
            headers: [],
            body: { type: 'text', contentType: 'text/plain', text: 'ñ\u{1F600}' },
        });

        expect(code).toContain('    Content = new StringContent("ñ\u{1F600}")');
    });

    it('sends a urlencoded body as pairs, a name given twice kept twice', () => {
        const code = csharpCommandOf({
            ...get,
            method: 'PUT',
            headers: [],
            body: {
                type: 'urlencoded',
                fields: [
                    ['a', '1'],
                    ['a', 'say "hi"'],
                    ['b"\\', 'x y'],
                ],
            },
        });

        expect(code).toBe(
            programOf('"PUT"', '"https://h.example.test/s?q=a%20b"', [
                '    Content = new FormUrlEncodedContent(new List<KeyValuePair<string, string>>',
                '    {',
                '        new KeyValuePair<string, string>("a", "1"),',
                String.raw`        new KeyValuePair<string, string>("a", "say \"hi\""),`,
                String.raw`        new KeyValuePair<string, string>("b\"\\", "x y"),`,
                '    }),',
            ]),
        );
    });

    it('keeps the Content-Type a urlencoded request set itself', () => {
        const code = csharpCommandOf({
            ...get,
            method: 'POST',
            headers: [['Content-Type', 'application/x-www-form-urlencoded; charset=utf-8']],
            body: { type: 'urlencoded', fields: [['a', '1']] },
        });

        expect(code).toBe(
            programOf(
                '"POST"',
                '"https://h.example.test/s?q=a%20b"',
                [
                    '    Content = new FormUrlEncodedContent(new List<KeyValuePair<string, string>>',
                    '    {',
                    '        new KeyValuePair<string, string>("a", "1"),',
                    '    }),',
                ],
                typed('application/x-www-form-urlencoded; charset=utf-8'),
            ),
        );
    });

    it('sends a form with each file opened from its path, and never a boundary of its own', () => {
        const code = csharpCommandOf({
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
            programOf('"POST"', '"https://h.example.test/s?q=a%20b"', [
                '    Content = new MultipartFormDataContent',
                '    {',
                '        { new StringContent("1"), "a" },',
                String.raw`        { new StreamContent(File.OpenRead("C:\\in\\report.pdf")), "doc", "report.pdf" },`,
                '        { new StreamContent(File.OpenRead("img/me.png")), "pic", "me.png" },',
                '    },',
            ]),
        );
    });

    /** .NET refuses a quote in the name of a part: it goes encoded, as the app sends it. */
    it('keeps a hostile form name, value, path and file name inside their literals', () => {
        const code = csharpCommandOf({
            ...get,
            method: 'POST',
            headers: [],
            body: {
                type: 'form',
                fields: [
                    { name: 'n\\"); evil("', value: 'two\nlines', kind: 'text' },
                    { name: 'f', value: 'dir/we"ird\\na"me.txt', kind: 'file' },
                ],
            },
        });

        expect(code).toBe(
            programOf('"POST"', '"https://h.example.test/s?q=a%20b"', [
                '    Content = new MultipartFormDataContent',
                '    {',
                String.raw`        { new StringContent("two\nlines"), "n\\%22); evil(%22" },`,
                String.raw`        { new StreamContent(File.OpenRead("dir/we\"ird\\na\"me.txt")), "f", "na%22me.txt" },`,
                '    },',
            ]),
        );
    });

    /** .NET keeps these on the content: with no body to carry them it gets an empty one. */
    it('sets content headers on the content, with an empty one when there is no body', () => {
        const code = csharpCommandOf({
            ...get,
            headers: [
                ['Content-Language', 'es'],
                ['expires', 'manana'],
            ],
        });

        expect(code).toBe(
            programOf(
                '"GET"',
                '"https://h.example.test/s?q=a%20b"',
                ['    Content = new ByteArrayContent(Array.Empty<byte>()),'],
                [
                    'request.Content.Headers.TryAddWithoutValidation("Content-Language", "es");',
                    'request.Content.Headers.TryAddWithoutValidation("expires", "manana");',
                ],
            ),
        );
    });
});

describe('the type a form field names', () => {
    it('is said on its part', () => {
        const code = csharpCommandOf(TYPED_FORM);

        expect(code).toContain(
            'System.Net.Http.Headers.MediaTypeHeaderValue.Parse("application/json")',
        );
        expect(code).toContain('System.Net.Http.Headers.MediaTypeHeaderValue.Parse("image/x-me")');
    });
});
