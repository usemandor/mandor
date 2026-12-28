import { describe, expect, it } from 'vitest';

import { javaCommandOf } from '../../src/snippet/java-command.js';
import type { SnippetRequest } from '../../src/snippet/snippet-request.js';
import { TYPED_FORM } from './typed-form.js';

const get: SnippetRequest = {
    method: 'GET',
    url: 'https://h.example.test/s?q=a%20b',
    headers: [['Accept', 'application/json']],
    body: { type: 'none' },
};

const CLIENT = 'OkHttpClient client = new OkHttpClient();';
const EXECUTE = 'Response response = client.newCall(request).execute();';

describe('the Java a request is copied as', () => {
    /**
     * A collection pulled from someone else names the values. A quote, left as it came, ends the
     * literal and runs what follows; a `\u0022` is read as a quote by Java before it reads the
     * literal, unless its backslash is escaped.
     */
    it('keeps a hostile value inside its literal', () => {
        const code = javaCommandOf({
            method: 'POST',
            url: 'https://h.example.test/p',
            headers: [
                ['x"); evil("', 'ends with a backslash\\'],
                ['Accept', 'a'],
            ],
            body: {
                type: 'text',
                contentType: 'text/plain; x="y"',
                text: '\\u0022\n',
            },
        });

        expect(code).toBe(
            [
                CLIENT,
                '',
                'RequestBody body = RequestBody.create("\\\\u0022\\n", MediaType.parse("text/plain; x=\\"y\\""));',
                '',
                'Request request = new Request.Builder()',
                '  .url("https://h.example.test/p")',
                '  .post(body)',
                '  .addHeader("x\\"); evil(\\"", "ends with a backslash\\\\")',
                '  .addHeader("Accept", "a")',
                '  .build();',
                '',
                EXECUTE,
            ].join('\n'),
        );
    });

    it('writes a control character as an octal escape of three digits, never as a unicode one', () => {
        const code = javaCommandOf({
            ...get,
            headers: [['X-C', '\u00011\u007f\b\f\t\r']],
        });

        expect(code).toContain('  .addHeader("X-C", "\\0011\\177\\b\\f\\t\\r")');
        expect(code).not.toContain('\\u');
    });

    it('writes a GET with .get() and its headers', () => {
        expect(javaCommandOf(get)).toBe(
            [
                CLIENT,
                '',
                'Request request = new Request.Builder()',
                '  .url("https://h.example.test/s?q=a%20b")',
                '  .get()',
                '  .addHeader("Accept", "application/json")',
                '  .build();',
                '',
                EXECUTE,
            ].join('\n'),
        );
    });

    it('leaves the body of a GET and a HEAD out, which OkHttp refuses', () => {
        const body = { type: 'text', contentType: 'text/plain', text: 'x' } as const;
        const head = javaCommandOf({ ...get, method: 'head', headers: [], body });

        expect(javaCommandOf({ ...get, headers: [], body })).not.toContain('RequestBody');
        expect(head).toContain('  .head()\n');
        expect(head).not.toContain('RequestBody');
    });

    it('sends the methods that write an empty body when the request has none', () => {
        const of = (method: string): string => javaCommandOf({ ...get, method, headers: [] });

        expect(of('POST')).toContain('  .post(RequestBody.create("", null))\n');
        expect(of('put')).toContain('  .put(RequestBody.create("", null))\n');
        expect(of('PATCH')).toContain('  .patch(RequestBody.create("", null))\n');
        expect(of('DELETE')).toContain('  .delete()\n');
    });

    it('sends a DELETE with the body the request carries', () => {
        const code = javaCommandOf({
            ...get,
            method: 'DELETE',
            headers: [],
            body: { type: 'text', contentType: 'text/plain', text: 'x' },
        });

        expect(code).toContain('  .delete(body)\n');
    });

    it('sends any other method by name, with its body or with null', () => {
        const none = javaCommandOf({ ...get, method: 'OPTIONS"', headers: [] });
        const withBody = javaCommandOf({
            ...get,
            method: 'LINK',
            headers: [],
            body: { type: 'text', contentType: 'text/plain', text: 'x' },
        });

        expect(none).toContain('  .method("OPTIONS\\"", null)\n');
        expect(withBody).toContain('  .method("LINK", body)\n');
    });

    it('sends a text body with the type the request named, and writes no header for it', () => {
        const json = { type: 'text', contentType: 'application/json', text: '{"a":1}' } as const;
        const code = javaCommandOf({ ...get, method: 'POST', headers: [], body: json });
        const named = javaCommandOf({
            ...get,
            method: 'POST',
            headers: [
                ['content-type', 'application/vnd.api+json'],
                ['X-A', '1'],
            ],
            body: json,
        });

        expect(code).toContain(
            'RequestBody body = RequestBody.create("{\\"a\\":1}", MediaType.parse("application/json"));\n',
        );
        expect(code).not.toContain('addHeader');
        expect(named).toContain('MediaType.parse("application/vnd.api+json"));');
        expect(named).toContain('  .addHeader("X-A", "1")\n');
        expect(named).not.toContain('addHeader("content-type"');
    });

    it('sends a urlencoded body as the form body, a name given twice kept twice', () => {
        const code = javaCommandOf({
            ...get,
            method: 'PUT',
            headers: [['Content-Type', 'text/plain']],
            body: {
                type: 'urlencoded',
                fields: [
                    ['a', '1'],
                    ['a"', 'x y'],
                ],
            },
        });

        expect(code).toBe(
            [
                CLIENT,
                '',
                'RequestBody body = new FormBody.Builder()',
                '  .add("a", "1")',
                '  .add("a\\"", "x y")',
                '  .build();',
                '',
                'Request request = new Request.Builder()',
                '  .url("https://h.example.test/s?q=a%20b")',
                '  .put(body)',
                '  .build();',
                '',
                EXECUTE,
            ].join('\n'),
        );
    });

    it('sends a form with each file read from its path, and never a boundary of its own', () => {
        const code = javaCommandOf({
            ...get,
            method: 'POST',
            headers: [['Content-Type', 'multipart/form-data; boundary=x']],
            body: {
                type: 'form',
                fields: [
                    { name: 'a', value: '1', kind: 'text' },
                    { name: 'doc', value: 'C:\\in\\report.pdf', kind: 'file' },
                    { name: 'pic', value: 'img/me.png', kind: 'file' },
                    { name: 'q"', value: 'C:\\in\\a"b.txt', kind: 'file' },
                ],
            },
        });

        expect(code).toBe(
            [
                CLIENT,
                '',
                'RequestBody body = new MultipartBody.Builder()',
                '  .setType(MultipartBody.FORM)',
                '  .addFormDataPart("a", "1")',
                '  .addFormDataPart("doc", "report.pdf", RequestBody.create(new File("C:\\\\in\\\\report.pdf"), MediaType.parse("application/octet-stream")))',
                '  .addFormDataPart("pic", "me.png", RequestBody.create(new File("img/me.png"), MediaType.parse("application/octet-stream")))',
                '  .addFormDataPart("q\\"", "a\\"b.txt", RequestBody.create(new File("C:\\\\in\\\\a\\"b.txt"), MediaType.parse("application/octet-stream")))',
                '  .build();',
                '',
                'Request request = new Request.Builder()',
                '  .url("https://h.example.test/s?q=a%20b")',
                '  .post(body)',
                '  .build();',
                '',
                EXECUTE,
            ].join('\n'),
        );
    });

    it('sends a form without fields as an empty body, which a multipart one cannot be', () => {
        const code = javaCommandOf({
            ...get,
            method: 'POST',
            headers: [],
            body: { type: 'form', fields: [] },
        });

        expect(code).toContain('RequestBody body = RequestBody.create("", null);\n');
        expect(code).not.toContain('MultipartBody');
    });

    it('keeps a header named twice as two calls, which the builder adds and does not replace', () => {
        const code = javaCommandOf({
            ...get,
            headers: [
                ['Accept', 'text/html'],
                ['accept', 'application/json'],
            ],
        });

        expect(code).toContain(
            '  .addHeader("Accept", "text/html")\n  .addHeader("accept", "application/json")\n',
        );
    });

    it('sends a QUERY by name, with the body the request carries', () => {
        const code = javaCommandOf({
            ...get,
            method: 'QUERY',
            headers: [],
            body: { type: 'text', contentType: 'application/json', text: '{"a":1}' },
        });

        expect(code).toContain('RequestBody body = RequestBody.create("{\\"a\\":1}"');
        expect(code).toContain('  .method("QUERY", body)\n');
    });
});

describe('the type a form field names', () => {
    it('is said on its part', () => {
        const code = javaCommandOf(TYPED_FORM);

        expect(code).toContain(
            '.addFormDataPart("data", null, RequestBody.create("{}".getBytes(java.nio.charset.StandardCharsets.UTF_8), MediaType.parse("application/json")))',
        );
        expect(code).toContain('MediaType.parse("image/x-me")');
    });
});
