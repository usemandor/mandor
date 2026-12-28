import { describe, expect, it } from 'vitest';

import { goesAsLatin1 } from '../../src/snippet/latin-header.js';
import { snippetOf } from '../../src/snippet/snippet-of.js';
import type { SnippetRequest } from '../../src/snippet/snippet-request.js';

function sending(value: string): SnippetRequest {
    return {
        method: 'GET',
        url: 'https://h.example.test/s',
        headers: [['X-A', value]],
        body: { type: 'none' },
    };
}

/** The app writes a header a byte per character: `é` leaves as E9, and past U+00FF it refuses. */
describe('a header with letters past ASCII', () => {
    it('is told apart from plain ASCII and from what no byte holds', () => {
        expect(goesAsLatin1('Señal é')).toBe(true);
        expect(goesAsLatin1('Senal')).toBe(false);
        expect(goesAsLatin1('5€ é')).toBe(false);
    });

    it('goes to curl in bash as the bytes, whatever the encoding of the terminal', () => {
        const code = snippetOf(sending("Se\u00f1al 'é'!"), 'curl', {});

        expect(code).toContain(String.raw`-H $'X-A: Se\xf1al \'\xe9\'\x21'`);
    });

    it('goes to Go as byte escapes', () => {
        const code = snippetOf(sending('Señal é'), 'go-native', {});

        expect(code).toContain(String.raw`req.Header.Add("X-A", "Se\xf1al \xe9")`);
    });

    it('goes to PHP converted from the UTF-8 of the file, inside the same quoting', () => {
        const code = snippetOf(sending("Se\u00f1al's"), 'php-curl', {});

        expect(code).toContain(`    iconv('UTF-8', 'ISO-8859-1', 'X-A: Señal\\'s'),`);
    });

    it('tells the C# client to write headers as Latin-1, which by default refuses them', () => {
        const code = snippetOf(sending('Señal é'), 'csharp-httpclient', {});

        expect(code).toContain(
            [
                'var handler = new SocketsHttpHandler',
                '{',
                '    RequestHeaderEncodingSelector = (_, _) => System.Text.Encoding.Latin1,',
                '};',
                'var client = new HttpClient(handler);',
            ].join('\n'),
        );
        expect(code).toContain('request.Headers.TryAddWithoutValidation("X-A", "Señal é");');
    });

    it.each(['curl', 'go-native', 'php-curl', 'csharp-httpclient'] as const)(
        'leaves %s as it was for ASCII and for what the app cannot send either',
        (target) => {
            for (const value of ['plain', '5€ é']) {
                const code = snippetOf(sending(value), target, {});

                expect(code).toContain(value);
                expect(code).not.toContain('\\x');
                expect(code).not.toContain('iconv');
                expect(code).not.toContain('Latin1');
            }
        },
    );
});
