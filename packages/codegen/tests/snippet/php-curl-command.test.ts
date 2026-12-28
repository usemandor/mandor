import { describe, expect, it } from 'vitest';

import { phpCurlCommandOf } from '../../src/snippet/php-curl-command.js';
import type { SnippetRequest } from '../../src/snippet/snippet-request.js';
import { TYPED_FORM } from './typed-form.js';

const get: SnippetRequest = {
    method: 'GET',
    url: 'https://h.example.test/s?q=a%20b',
    headers: [['Accept', 'application/json']],
    body: { type: 'none' },
};

describe('the PHP a request is copied as', () => {
    /**
     * A collection pulled from someone else names the values, and a double-quoted PHP string runs
     * `{${…}}` inside it. Every value goes in single quotes, where only `\` and `'` mean anything.
     */
    it('keeps a hostile value inside its literal, where nothing in it runs', () => {
        const evil = "{${system('id')}}$x\\";
        const code = phpCurlCommandOf(
            {
                method: 'POST',
                url: 'https://h.example.test/p',
                headers: [['X-Evil', evil]],
                body: { type: 'text', contentType: 'text/plain', text: evil },
            },
            {},
        );
        const escaped = "{${system(\\'id\\')}}$x\\\\";

        expect(code).toContain(`'X-Evil: ${escaped}',`);
        expect(code).toContain(`CURLOPT_POSTFIELDS => '${escaped}',`);
        expect(code).not.toContain('"');
    });

    it('writes a GET with its headers and no body', () => {
        expect(phpCurlCommandOf(get, {})).toBe(
            [
                '<?php',
                '',
                '$curl = curl_init();',
                '',
                'curl_setopt_array($curl, [',
                "  CURLOPT_URL => 'https://h.example.test/s?q=a%20b',",
                '  CURLOPT_RETURNTRANSFER => true,',
                "  CURLOPT_ENCODING => '',",
                '  CURLOPT_HTTP_VERSION => CURL_HTTP_VERSION_1_1,',
                "  CURLOPT_CUSTOMREQUEST => 'GET',",
                '  CURLOPT_HTTPHEADER => [',
                "    'Accept: application/json',",
                '  ],',
                ']);',
                '',
                '$response = curl_exec($curl);',
                '$err = curl_error($curl);',
                '',
                'if ($err) {',
                "  echo 'cURL Error #:' . $err;",
                '} else {',
                '  echo $response;',
                '}',
            ].join('\n'),
        );
    });

    it('writes the timeout and the redirects only when the request kept them', () => {
        const code = phpCurlCommandOf(get, { timeoutSeconds: 30, maxRedirects: 0 });

        expect(code).toContain('  CURLOPT_MAXREDIRS => 0,\n  CURLOPT_TIMEOUT => 30,\n');
        expect(phpCurlCommandOf(get, {})).not.toMatch(/MAXREDIRS|TIMEOUT/);
    });

    it('says the type of a text body unless the request already did', () => {
        const code = phpCurlCommandOf(
            {
                ...get,
                method: 'POST',
                headers: [],
                body: { type: 'text', contentType: 'application/json', text: '{"a":1}' },
            },
            {},
        );

        expect(code).toContain('  CURLOPT_POSTFIELDS => \'{"a":1}\',');
        expect(code).toContain("    'Content-Type: application/json',");
    });

    it('keeps the type the request named for its body', () => {
        const code = phpCurlCommandOf(
            {
                ...get,
                method: 'POST',
                headers: [['content-type', 'application/vnd.api+json']],
                body: { type: 'text', contentType: 'application/json', text: '{}' },
            },
            {},
        );

        expect(code).toContain("    'content-type: application/vnd.api+json',");
        expect(code).not.toContain('Content-Type: application/json');
    });

    it('encodes the fields of a urlencoded body', () => {
        const code = phpCurlCommandOf(
            {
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
            },
            {},
        );

        expect(code).toContain("  CURLOPT_POSTFIELDS => 'a=1&b=x%20y%26z',");
        expect(code).toContain("    'Content-Type: application/x-www-form-urlencoded',");
    });

    it('sends a form as fields, a file read from its path, and never a boundary of its own', () => {
        const code = phpCurlCommandOf(
            {
                ...get,
                method: 'POST',
                headers: [['Content-Type', 'multipart/form-data; boundary=x']],
                body: {
                    type: 'form',
                    fields: [
                        { name: 'a', value: '1', kind: 'text' },
                        { name: 'doc', value: 'report.pdf', kind: 'file' },
                    ],
                },
            },
            {},
        );

        expect(code).toContain(
            [
                '  CURLOPT_POSTFIELDS => [',
                "    'a' => '1',",
                "    'doc' => new CURLFile('report.pdf'),",
                '  ],',
            ].join('\n'),
        );
        expect(code).not.toContain('boundary');
        expect(code).not.toContain('CURLOPT_HTTPHEADER');
    });
});

describe('the PHP that sends what the app sends', () => {
    const post = { ...get, method: 'POST', headers: [] };

    /** Curl drops a header written `name:` with nothing after it. */
    it('sends an empty header with ;', () => {
        const code = phpCurlCommandOf({ ...get, headers: [['X-Empty', '']] }, {});

        expect(code).toContain("'X-Empty;',");
    });

    /** Without NOBODY curl waits for the body of a HEAD and ends in an error. */
    it('asks for no body on HEAD', () => {
        expect(phpCurlCommandOf({ ...get, method: 'HEAD' }, {})).toContain(
            '  CURLOPT_NOBODY => true,',
        );
        expect(phpCurlCommandOf(get, {})).not.toContain('NOBODY');

        const body = { type: 'text', contentType: 'text/plain', text: 'x' } as const;

        expect(phpCurlCommandOf({ ...post, method: 'HEAD', body }, {})).not.toContain('NOBODY');
    });

    it('names a file in a form by its last segment, never by the whole path', () => {
        const fields = [
            { name: 'doc', value: 'C:\\Users\\ana\\report.pdf', kind: 'file' },
        ] as const;
        const code = phpCurlCommandOf({ ...post, body: { type: 'form', fields: [...fields] } }, {});

        expect(code).toContain(
            String.raw`'doc' => new CURLFile('C:\\Users\\ana\\report.pdf', null, 'report.pdf'),`,
        );
    });

    /** An array keeps one value per name: a repeated one needs the body written out. */
    it('writes the multipart body itself when a form repeats a name', () => {
        const evil = `"$x {$y}'`;
        const code = phpCurlCommandOf(
            {
                ...post,
                body: {
                    type: 'form',
                    fields: [
                        { name: 't', value: evil, kind: 'text' },
                        { name: 't', value: 'dir/a.txt', kind: 'file' },
                        { name: 'q"\r\n', value: '2', kind: 'text' },
                    ],
                },
            },
            {},
        );

        expect(code).toContain(String.raw`['name="t"', '"$x {$y}\''],`);
        expect(code).toContain(
            `['name="t"; filename="a.txt"' . "\\r\\nContent-Type: application/octet-stream", file_get_contents('dir/a.txt')],`,
        );
        expect(code).toContain(`['name="q%22%0D%0A"', '2'],`);
        expect(code).toContain("'Content-Type: multipart/form-data; boundary=' . $boundary,");
        expect(code).toContain('CURLOPT_POSTFIELDS => $payload,');
    });

    it('does not call curl_close, which PHP warns about and ignores', () => {
        expect(phpCurlCommandOf(get, {})).not.toContain('curl_close');
    });
});

describe('the type a form field names', () => {
    it('is said on its part', () => {
        const code = phpCurlCommandOf(TYPED_FORM, {});

        expect(code).toContain(String.raw`"\r\nContent-Type: " . 'application/json'`);
        expect(code).toContain(String.raw`"\r\nContent-Type: " . 'image/x-me'`);
    });
});

describe('a file that names its type in a form curl writes', () => {
    it.each([
        ['under its last segment, when it has a folder', 'img/me.png', ", 'me.png'"],
        ['with no other name, when the path is one already', 'me.png', ''],
    ])('goes %s', (_what, path, name) => {
        const code = phpCurlCommandOf(
            {
                ...get,
                method: 'POST',
                headers: [],
                body: {
                    type: 'form',
                    fields: [{ name: 'pic', value: path, kind: 'file', contentType: 'image/x-me' }],
                },
            },
            {},
        );

        expect(code).toContain(`'pic' => new CURLFile('${path}', 'image/x-me'${name}),`);
    });
});
