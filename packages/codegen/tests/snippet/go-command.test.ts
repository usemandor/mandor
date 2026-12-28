import { describe, expect, it } from 'vitest';

import { goCommandOf, type GoOptions } from '../../src/snippet/go-command.js';
import type { SnippetBody, SnippetRequest } from '../../src/snippet/snippet-request.js';

const get: SnippetRequest = {
    method: 'GET',
    url: 'https://h.example.test/s?q=a%20b',
    headers: [['Accept', 'application/json']],
    body: { type: 'none' },
};

function withBody(body: SnippetBody): SnippetRequest {
    return { ...get, body };
}

function post(body: SnippetBody, headers: SnippetRequest['headers'] = []): SnippetRequest {
    return { ...get, method: 'POST', headers, body };
}

const plain: GoOptions = { timeoutSeconds: undefined, insecureSkipVerify: false };

/** The names between the parentheses of the import block. */
function importsOf(code: string): string[] {
    const block = /import \(\n([^)]*)\)/.exec(code)?.[1] ?? '';

    return block
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => line.trim().replaceAll('"', ''));
}

describe('the Go a request is copied as', () => {
    /**
     * A collection pulled from someone else names the headers and the values. A quote of a name
     * left as it came closes the literal and runs what follows; a backslash at the end of a value
     * eats the quote that closes it. Every string goes as a Go literal, which escapes both.
     */
    it('keeps a hostile value inside its literal', () => {
        const code = goCommandOf(
            {
                method: 'POST',
                url: 'https://h.example.test/p',
                headers: [
                    ['x"); evil("', 'v'],
                    ['X-Back', 'ends\\'],
                ],
                body: { type: 'text', contentType: 'text/plain', text: 'say \\"hi\\"\nbye' },
            },
            plain,
        );

        expect(code).toContain(String.raw`req.Header.Add("x\"); evil(\"", "v")`);
        expect(code).toContain(String.raw`req.Header.Add("X-Back", "ends\\")`);
        expect(code).toContain(String.raw`payload := strings.NewReader("say \\\"hi\\\"\nbye")`);
        expect(code).not.toContain('evil("');
    });

    it('keeps a hostile form name and file path inside their literals', () => {
        const fields = [{ name: 'd"oc', value: 'dir/"x".txt', kind: 'file' }] as const;
        const code = goCommandOf(post({ type: 'form', fields: [...fields] }), plain);

        expect(code).toContain(String.raw`file0, _ := os.Open("dir/\"x\".txt")`);
        expect(code).toContain(String.raw`writer.CreateFormFile("d\"oc", "\"x\".txt")`);
    });

    it('escapes each control character, the byte order mark and a lone surrogate', () => {
        const code = goCommandOf(
            {
                ...get,
                headers: [['X-Ctl', 'a\u0000b\u007f\u0001\r\t\uFEFF\ud800é\u2028']],
            },
            plain,
        );

        expect(code).toContain(
            String.raw`req.Header.Add("X-Ctl", "a\x00b\x7f\x01\r\t\ufeff` + '\uFFFDé\u2028")',
        );
        expect(code).not.toContain('\u0000');
        expect(code).not.toContain('\uFEFF');
    });

    it('writes a GET through the default client', () => {
        expect(goCommandOf(get, plain)).toBe(
            [
                'package main',
                '',
                'import (',
                '\t"fmt"',
                '\t"io"',
                '\t"net/http"',
                ')',
                '',
                'func main() {',
                '\turl := "https://h.example.test/s?q=a%20b"',
                '',
                '\treq, _ := http.NewRequest("GET", url, nil)',
                '',
                '\treq.Header.Add("Accept", "application/json")',
                '',
                '\tres, _ := http.DefaultClient.Do(req)',
                '',
                '\tdefer res.Body.Close()',
                '\tbody, _ := io.ReadAll(res.Body)',
                '',
                '\tfmt.Println(string(body))',
                '}',
            ].join('\n'),
        );
    });

    it('sends a text body as typed and says its type unless the request already did', () => {
        const json = { type: 'text', contentType: 'application/json', text: '{"a":1}' } as const;
        const code = goCommandOf(post(json), plain);
        const named = goCommandOf(
            post(json, [['content-type', 'application/vnd.api+json']]),
            plain,
        );

        expect(code).toContain('\t' + String.raw`payload := strings.NewReader("{\"a\":1}")`);
        expect(code).toContain('http.NewRequest("POST", url, payload)');
        expect(code).toContain('\treq.Header.Add("Content-Type", "application/json")\n');
        expect(named).toContain('\treq.Header.Add("content-type", "application/vnd.api+json")\n');
        expect(named).not.toContain('"Content-Type"');
    });

    it('sends a urlencoded body encoded, a name given twice kept twice and in order', () => {
        const fields: [string, string][] = [
            ['b', '1'],
            ['a', 'x y&"'],
            ['b', '2'],
        ];
        const code = goCommandOf(post({ type: 'urlencoded', fields }), plain);

        expect(code).toContain('\tpayload := strings.NewReader("b=1&a=x%20y%26%22&b=2")\n');
        expect(code).toContain(
            '\treq.Header.Add("Content-Type", "application/x-www-form-urlencoded")\n',
        );
    });

    it('sends a form with each file read from its path, and never a boundary of its own', () => {
        const code = goCommandOf(
            post(
                {
                    type: 'form',
                    fields: [
                        { name: 'a', value: '1', kind: 'text' },
                        { name: 'doc', value: 'C:\\in\\report.pdf', kind: 'file' },
                        { name: 'pic', value: 'img/me.png', kind: 'file' },
                    ],
                },
                [
                    ['Content-Type', 'multipart/form-data; boundary=x'],
                    ['Accept', '*/*'],
                ],
            ),
            plain,
        );

        expect(importsOf(code)).toEqual(['bytes', 'fmt', 'io', 'mime/multipart', 'net/http', 'os']);
        expect(code).toContain(
            [
                '\turl := "https://h.example.test/s?q=a%20b"',
                '',
                '\tpayload := &bytes.Buffer{}',
                '\twriter := multipart.NewWriter(payload)',
                '',
                '\t_ = writer.WriteField("a", "1")',
                '\tfile1, _ := os.Open("C:\\\\in\\\\report.pdf")',
                '\tdefer file1.Close()',
                '\tpart1, _ := writer.CreateFormFile("doc", "report.pdf")',
                '\t_, _ = io.Copy(part1, file1)',
                '\tfile2, _ := os.Open("img/me.png")',
                '\tdefer file2.Close()',
                '\tpart2, _ := writer.CreateFormFile("pic", "me.png")',
                '\t_, _ = io.Copy(part2, file2)',
                '',
                '\t_ = writer.Close()',
                '',
                '\treq, _ := http.NewRequest("POST", url, payload)',
                '',
                '\treq.Header.Add("Accept", "*/*")',
                '\treq.Header.Add("Content-Type", writer.FormDataContentType())',
                '',
                '\tres, _ := http.DefaultClient.Do(req)',
            ].join('\n'),
        );
    });

    it.each<[string, GoOptions, string[], string[]]>([
        [
            'a timeout, whole seconds',
            { timeoutSeconds: 30, insecureSkipVerify: false },
            ['client := &http.Client{', '\tTimeout: 30 * time.Second,', '}'],
            ['fmt', 'io', 'net/http', 'time'],
        ],
        [
            'the check of the certificate off, on a copy of the default transport',
            { timeoutSeconds: undefined, insecureSkipVerify: true },
            [
                'transport := http.DefaultTransport.(*http.Transport).Clone()',
                'transport.TLSClientConfig = &tls.Config{InsecureSkipVerify: true}',
                '',
                'client := &http.Client{',
                '\tTransport: transport,',
                '}',
            ],
            ['crypto/tls', 'fmt', 'io', 'net/http'],
        ],
        [
            'both options on one client, lined up',
            { timeoutSeconds: 5, insecureSkipVerify: true },
            [
                'client := &http.Client{',
                '\tTimeout:   5 * time.Second,',
                '\tTransport: transport,',
                '}',
            ],
            ['crypto/tls', 'fmt', 'io', 'net/http', 'time'],
        ],
    ])('writes %s', (_name, options, lines, imports) => {
        const code = goCommandOf(get, options);

        expect(code).toContain(lines.map((line) => `\t${line}`.replace(/^\t$/, '')).join('\n'));
        expect(code).toContain('\tres, _ := client.Do(req)\n');
        expect(code).not.toContain('http.DefaultClient');
        expect(importsOf(code)).toEqual(imports);
    });

    it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
        'writes no timeout for %s, which is none in Go or no number of seconds',
        (seconds) => {
            const code = goCommandOf(get, { timeoutSeconds: seconds, insecureSkipVerify: false });

            expect(code).toContain('http.DefaultClient.Do(req)');
            expect(code).not.toContain('time.Second');
            expect(importsOf(code)).toEqual(['fmt', 'io', 'net/http']);
        },
    );

    /** Go refuses a program with an import it does not use, and one it uses without importing. */
    it.each<[string, SnippetRequest, GoOptions]>([
        ['no body', get, plain],
        ['a text body', withBody({ type: 'text', contentType: 'text/plain', text: 'x' }), plain],
        [
            'a urlencoded body',
            withBody({ type: 'urlencoded', fields: [['a', '1']] }),
            { timeoutSeconds: 2, insecureSkipVerify: false },
        ],
        [
            'a form without a file',
            withBody({ type: 'form', fields: [{ name: 'f', value: '1', kind: 'text' }] }),
            plain,
        ],
        [
            'a form with a file',
            withBody({ type: 'form', fields: [{ name: 'f', value: 'a.txt', kind: 'file' }] }),
            { timeoutSeconds: 2, insecureSkipVerify: true },
        ],
    ])('imports exactly what is used with %s', (_name, request, options) => {
        const code = goCommandOf(request, options);
        const program = code.slice(code.indexOf('func main'));
        const names = importsOf(code);

        for (const name of names) {
            expect(program).toContain(`${name.split('/').pop() ?? ''}.`);
        }

        for (const name of ['strings', 'bytes', 'multipart', 'os', 'time', 'tls']) {
            const imported = names.some((imports) => imports.endsWith(name));

            expect(program.includes(`${name}.`)).toBe(imported);
        }
    });
});

/** Go drops a Host left among the headers: the request has a field of its own for it. */
describe('a Host header in Go', () => {
    it('is set on the request, not added to its headers', () => {
        const code = goCommandOf({ ...get, headers: [['host', 'tienda.test']] }, plain);

        expect(code).toContain('req.Host = "tienda.test"');
        expect(code).not.toContain('req.Header.Add');
    });
});
