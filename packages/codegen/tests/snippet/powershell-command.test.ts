import { describe, expect, it } from 'vitest';

import { powershellCommandOf } from '../../src/snippet/powershell-command.js';
import type { SnippetRequest } from '../../src/snippet/snippet-request.js';
import { TYPED_FORM } from './typed-form.js';

const get: SnippetRequest = {
    method: 'GET',
    url: 'https://h.example.test/s?q=a%20b',
    headers: [['Accept', 'application/json']],
    body: { type: 'none' },
};

describe('the PowerShell a request is copied as', () => {
    /**
     * A collection pulled from someone else names the values. A double-quoted string runs a
     * `$(…)` inside it, and a quote of the value's own would close the literal: every value goes
     * in single quotes, its quotes doubled, the typographic ones PowerShell takes for `'` too.
     */
    it('keeps a hostile value inside its literal, where nothing in it runs', () => {
        const evil = 'a\'b‘c$(whoami)`"d';
        const code = powershellCommandOf({
            method: 'POST',
            url: "https://h.example.test/it's",
            headers: [['X-Evil', evil]],
            body: { type: 'text', contentType: 'text/plain', text: evil },
        });
        const literal = "'a''b‘‘c$(whoami)`\"d'";

        expect(code).toContain(`$headers.Add('X-Evil', ${literal})`);
        expect(code).toContain(`-Body ${literal}`);
        expect(code).toContain("-Uri 'https://h.example.test/it''s'");
        expect(code.replaceAll(literal, '')).not.toContain('"');
    });

    it('writes a GET with its headers and no body', () => {
        expect(powershellCommandOf(get)).toBe(
            [
                '$headers = @{}',
                "$headers.Add('Accept', 'application/json')",
                "$response = Invoke-WebRequest -Uri 'https://h.example.test/s?q=a%20b' -Method 'GET' -Headers $headers",
            ].join('\n'),
        );
    });

    it('leaves the headers out when there are none', () => {
        expect(powershellCommandOf({ ...get, headers: [] })).toBe(
            "$response = Invoke-WebRequest -Uri 'https://h.example.test/s?q=a%20b' -Method 'GET'",
        );
    });

    it('says the type of a text body with -ContentType, not as a header', () => {
        const code = powershellCommandOf({
            ...get,
            method: 'POST',
            headers: [['content-type', 'application/json; charset=utf-8']],
            body: { type: 'text', contentType: 'application/json', text: '{"a":1}' },
        });

        expect(code).toContain("-ContentType 'application/json; charset=utf-8' -Body '{\"a\":1}'");
        expect(code).not.toContain('$headers');
    });

    it('encodes the fields of a urlencoded body', () => {
        const code = powershellCommandOf({
            ...get,
            method: 'PUT',
            headers: [],
            body: {
                type: 'urlencoded',
                fields: [
                    ['a', '1'],
                    ['b', 'x y&z'],
                ],
            },
        });

        expect(code).toContain(
            "-ContentType 'application/x-www-form-urlencoded' -Body 'a=1&b=x%20y%26z'",
        );
    });

    it('sends a form with -Form, a file read from its path, and never a boundary of its own', () => {
        const code = powershellCommandOf({
            ...get,
            method: 'POST',
            headers: [['Content-Type', 'multipart/form-data; boundary=x']],
            body: {
                type: 'form',
                fields: [
                    { name: 'a', value: '1', kind: 'text' },
                    { name: 'a', value: '2', kind: 'text' },
                    { name: 'doc', value: "my 'report'.pdf", kind: 'file' },
                ],
            },
        });

        expect(code).toBe(
            [
                '$form = [ordered]@{',
                "    'a' = @('1', '2')",
                "    'doc' = Get-Item -LiteralPath 'my ''report''.pdf'",
                '}',
                "$response = Invoke-WebRequest -Uri 'https://h.example.test/s?q=a%20b' -Method 'POST' -Form $form",
            ].join('\n'),
        );
    });

    it('keeps each file of a name given twice apart from the next one', () => {
        const code = powershellCommandOf({
            ...get,
            method: 'POST',
            headers: [],
            body: {
                type: 'form',
                fields: [
                    { name: 'doc', value: 'a.pdf', kind: 'file' },
                    { name: 'doc', value: 'b.pdf', kind: 'file' },
                ],
            },
        });

        expect(code).toContain(
            "    'doc' = @((Get-Item -LiteralPath 'a.pdf'), (Get-Item -LiteralPath 'b.pdf'))",
        );
    });

    /** .NET throws on a quote in the name of a part: it goes encoded, as the app sends it. */
    it('encodes the quote of a field name', () => {
        const code = powershellCommandOf({
            ...get,
            method: 'POST',
            headers: [],
            body: { type: 'form', fields: [{ name: 'q"n', value: '1', kind: 'text' }] },
        });

        expect(code).toContain("    'q%22n' = '1'");
    });

    /** A hashtable refuses a key it already holds, whatever its case: one header, its values joined. */
    it('joins the values of a header named twice', () => {
        const code = powershellCommandOf({
            ...get,
            headers: [
                ['Accept', 'text/html'],
                ['accept', 'application/json'],
            ],
        });

        expect(code).toContain("$headers.Add('Accept', 'text/html, application/json')");
    });

    it('sends a method PowerShell does not list with -CustomMethod', () => {
        expect(powershellCommandOf({ ...get, method: 'PURGE' })).toContain("-CustomMethod 'PURGE'");
    });

    it('sends a QUERY by -CustomMethod, with the body and the type the request carries', () => {
        const code = powershellCommandOf({
            ...get,
            method: 'QUERY',
            headers: [],
            body: { type: 'text', contentType: 'application/json', text: '{"a":1}' },
        });

        expect(code).toBe(
            "$response = Invoke-WebRequest -Uri 'https://h.example.test/s?q=a%20b' -CustomMethod 'QUERY' -ContentType 'application/json' -Body '{\"a\":1}'",
        );
    });

    /** A hashtable takes `id` and `ID` for one key and does not parse. */
    it('writes a form whose names differ only in case with a dictionary that tells them apart', () => {
        const code = powershellCommandOf({
            ...get,
            method: 'POST',
            headers: [],
            body: {
                type: 'form',
                fields: [
                    { name: 'id', value: '1', kind: 'text' },
                    { name: 'ID', value: '2', kind: 'text' },
                ],
            },
        });

        expect(code).toContain(
            [
                '$form = [System.Collections.Specialized.OrderedDictionary]::new()',
                "$form.Add('id', '1')",
                "$form.Add('ID', '2')",
            ].join('\n'),
        );
    });
});

describe('the type a form field names', () => {
    it('is said on its part', () => {
        const code = powershellCommandOf(TYPED_FORM);

        expect(code).toContain(' = [System.Net.Http.MultipartFormDataContent]::new()');
        expect(code).toContain(
            ".Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse('application/json')",
        );
        expect(code).toContain(
            ".Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse('image/x-me')",
        );
        expect(code).toContain('-Body ');
    });
});

describe('a form PowerShell cannot take from a hashtable', () => {
    function formOf(fields: Extract<SnippetRequest['body'], { type: 'form' }>['fields']) {
        return powershellCommandOf({
            ...get,
            method: 'POST',
            headers: [],
            body: { type: 'form', fields },
        });
    }

    it('keeps every value of a name given twice beside a name that differs only in case', () => {
        const code = formOf([
            { name: 'id', value: '1', kind: 'text' },
            { name: 'id', value: 'a.pdf', kind: 'file' },
            { name: 'ID', value: '2', kind: 'text' },
        ]);

        expect(code).toContain("$form.Add('id', @('1', (Get-Item -LiteralPath 'a.pdf')))");
        expect(code).toContain("$form.Add('ID', '2')");
    });

    /** Built by hand, a part is told only what `-Form` would have said of it. */
    it('gives an untyped file the type of bytes and an untyped text none', () => {
        const code = formOf([
            { name: 'meta', value: '{}', kind: 'text', contentType: 'application/json' },
            { name: 'note', value: 'hi', kind: 'text' },
            { name: 'doc', value: 'a.bin', kind: 'file' },
        ]);

        expect(code).not.toContain('$part2.Headers.ContentType');
        expect(code).toContain(
            "$part3.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse('application/octet-stream')",
        );
    });
});
