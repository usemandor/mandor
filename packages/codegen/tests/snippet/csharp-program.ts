import type { SnippetRequest } from '../../src/snippet/snippet-request.js';

export const get: SnippetRequest = {
    method: 'GET',
    url: 'https://h.example.test/s?q=a%20b',
    headers: [['Accept', 'application/json']],
    body: { type: 'none' },
};

const SEND = [
    '',
    'using (var response = await client.SendAsync(request))',
    '{',
    '    response.EnsureSuccessStatusCode();',
    '    var body = await response.Content.ReadAsStringAsync();',
    '    Console.WriteLine(body);',
    '}',
];

/** The program around the properties of the request message and the headers added after it. */
export function programOf(
    method: string,
    url: string,
    properties: string[],
    after: string[] = [],
): string {
    return [
        'var client = new HttpClient();',
        'var request = new HttpRequestMessage',
        '{',
        `    Method = new HttpMethod(${method}),`,
        `    RequestUri = new Uri(${url}),`,
        ...properties,
        '};',
        ...after,
        ...SEND,
    ].join('\n');
}

/** The content's own type is taken off first, so the one of the request goes alone. */
export function typed(contentType: string): string[] {
    return [
        'request.Content.Headers.Remove("Content-Type");',
        `request.Content.Headers.TryAddWithoutValidation("Content-Type", "${contentType}");`,
    ];
}
